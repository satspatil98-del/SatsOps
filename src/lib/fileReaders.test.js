import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv.js'
import { readDocx } from './docx.js'
import { groupLines, layoutBlocks, linesToTable, linesToText } from './pdfLayout.js'
import { classifyNumberFormat, formatSerial, readXlsx } from './xlsx.js'

const fixture = (path) => new Uint8Array(readFileSync(new URL(path, import.meta.url)))

describe('parseCsv', () => {
  it('reads quoted cells, escaped quotes, CRLF and a byte-order mark', () => {
    expect(parseCsv('﻿Day,Activity\r\nMon,"Gym, ""legs"""\r\n\r\n"Tue, Thu","Line\nbreak"\r\n')).toEqual([
      ['Day', 'Activity'],
      ['Mon', 'Gym, "legs"'],
      ['Tue, Thu', 'Line\nbreak'],
    ])
  })

  it('detects semicolon and tab delimiters', () => {
    expect(parseCsv('a;b;c\n1;2;3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']])
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']])
  })

  it('reads the weekly routine fixture', () => {
    const rows = parseCsv(new TextDecoder().decode(fixture('../test/fixtures/weekly-routine.csv')))
    expect(rows[0]).toEqual(['Day', 'Start', 'End', 'Activity', 'Location'])
    expect(rows[6]).toEqual(['Tue, Thu', '18:00', '19:30', 'Gym, strength training', 'Fitness First'])
  })
})

describe('readXlsx', () => {
  it('reads every sheet with merged cells filled in', async () => {
    const sheets = await readXlsx(fixture('../../public/samples/mba-timetable.xlsx'))
    expect(sheets.map((sheet) => sheet.name)).toEqual(['Timetable', 'Exams'])
    const [timetable] = sheets
    expect(timetable.rows[1]).toEqual(['Time', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'])
    expect(timetable.rows[2][1]).toBe('Corporate Strategy\nRoom 204')
    // The lab is one cell merged over two hour slots.
    expect(timetable.rows[5][2]).toBe('Financial Modelling Lab\nComputer Lab 1')
    expect(timetable.rows[6][2]).toBe('Financial Modelling Lab\nComputer Lab 1')
    expect(timetable.rows[4].slice(1)).toEqual(Array(6).fill('Lunch break'))
  })

  it('turns date and time numbers into dates and times', async () => {
    const [, exams] = await readXlsx(fixture('../../public/samples/mba-timetable.xlsx'))
    expect(exams.rows[2]).toEqual(['Corporate Strategy', '2027-01-18', '10:00', '13:00', 'Exam Hall A'])
  })

  it('classifies number formats and converts serial numbers', () => {
    expect(classifyNumberFormat(14)).toBe('date')
    expect(classifyNumberFormat(20)).toBe('time')
    expect(classifyNumberFormat(22)).toBe('datetime')
    expect(classifyNumberFormat(164, 'dd mmm yyyy')).toBe('date')
    expect(classifyNumberFormat(165, '[$-409]h:mm AM/PM')).toBe('time')
    expect(classifyNumberFormat(166, '"Room "0')).toBeNull()
    expect(classifyNumberFormat(0, 'General')).toBeNull()
    expect(formatSerial(46405, 'date')).toBe('2027-01-18')
    expect(formatSerial(0.375, 'time')).toBe('09:00')
    expect(formatSerial(46405.5625, 'datetime')).toBe('2027-01-18 13:30')
    expect(formatSerial(44943, 'date', true)).toBe('2027-01-18')
  })

  it('rejects files that are not workbooks', async () => {
    await expect(readXlsx(new Uint8Array([1, 2, 3]))).rejects.toThrow(/valid Office document/)
  })
})

describe('readDocx', () => {
  it('returns paragraphs and tables in reading order', async () => {
    const blocks = await readDocx(fixture('../test/fixtures/revised-timetable.docx'))
    expect(blocks.map((block) => block.kind)).toEqual(['text', 'table', 'text'])
    expect(blocks[0].text).toMatch(/^Revised timetable from Monday\nDear students/)
    expect(blocks[0].text).toMatch(/17 December 2026, 4:30 PM/)
    expect(blocks[1].rows[0]).toEqual(['Time', 'Mon', 'Wed', 'Fri'])
    expect(blocks[1].rows[2]).toEqual(['11:00 AM - 12:30 PM', 'Marketing Management (Room 118)', '', 'Operations Management (Room 204)'])
    expect(blocks[2].text).toBe('Contact the programme office with any questions.')
  })
})

describe('PDF layout', () => {
  // A small timetable as PDF.js would report it: 12-unit text, columns at x = 40, 140, 240, 340.
  const run = (str, x, y, width = str.length * 5) => ({ str, x, y, width, height: 12 })
  const runs = [
    run('Weekly', 40, 760),
    run('timetable', 74, 760),
    run('Time', 40, 720),
    run('Monday', 140, 720),
    run('Tuesday', 240, 720),
    run('Wednesday', 340, 720),
    run('Corporate Strategy', 140, 694),
    run('9:00 – 10:30', 40, 688),
    run('Business Analytics', 240, 688),
    run('Room 204', 140, 682),
    run('11:00 – 12:30', 40, 650),
    run('Marketing', 340, 650),
    run('Room 118', 340, 638),
    run('Questions? Ask the office.', 40, 560),
  ]

  it('groups runs into lines and cells', () => {
    const lines = groupLines(runs)
    expect(lines[0].cells.map((cell) => cell.text)).toEqual(['Weekly timetable'])
    expect(lines[1].cells.map((cell) => cell.text)).toEqual(['Time', 'Monday', 'Tuesday', 'Wednesday'])
    expect(linesToText(lines)).toMatch(/^Weekly timetable\n\nTime \| Monday \| Tuesday \| Wednesday\n/)
    // A big gap before the footer starts a new paragraph.
    expect(linesToText(lines)).toMatch(/\n\nQuestions\? Ask the office\.$/)
  })

  it('rebuilds the table with wrapped cells joined to their row', () => {
    const table = linesToTable(groupLines(runs))
    expect(table.rows).toEqual([
      ['Time', 'Monday', 'Tuesday', 'Wednesday'],
      ['9:00 – 10:30', 'Corporate Strategy\nRoom 204', 'Business Analytics', ''],
      ['11:00 – 12:30', '', '', 'Marketing\nRoom 118'],
    ])
    expect(table.firstLine).toBe(1)
    expect(groupLines(runs)[table.lastLine + 1].cells[0].text).toBe('Questions? Ask the office.')
  })

  it('finds no table in plain prose', () => {
    expect(linesToTable(groupLines([run('Just one line of text', 40, 700)]))).toBeNull()
    expect(layoutBlocks([run('Just one line of text', 40, 700)])).toEqual([{ kind: 'text', text: 'Just one line of text' }])
  })

  it('splits a page into the text above, the table and the text below', () => {
    const blocks = layoutBlocks(runs)
    expect(blocks.map((block) => block.kind)).toEqual(['text', 'table', 'text'])
    expect(blocks[0].text).toBe('Weekly timetable')
    expect(blocks[1].rows[0]).toEqual(['Time', 'Monday', 'Tuesday', 'Wednesday'])
    expect(blocks[2].text).toBe('Questions? Ask the office.')
    expect(layoutBlocks([])).toEqual([])
  })
})
