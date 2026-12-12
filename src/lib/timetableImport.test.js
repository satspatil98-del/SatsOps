import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv.js'
import { readDocx } from './docx.js'
import {
  analyseBlocks,
  formatDays,
  guessCategory,
  parseDays,
  parseTime,
  parseTimeRange,
  parseWeekday,
  splitCell,
  tableToText,
} from './timetableImport.js'
import { readXlsx } from './xlsx.js'

const TODAY = '2026-12-11' // a Friday
const fixture = (path) => new Uint8Array(readFileSync(new URL(path, import.meta.url)))
const pick = ({ title, daysOfWeek, startTime, endTime, location }) => ({ title, daysOfWeek, startTime, endTime, location })

describe('parseWeekday and parseDays', () => {
  it('reads weekday names and abbreviations', () => {
    expect(parseWeekday('Monday')).toBe(1)
    expect(parseWeekday('THURS')).toBe(4)
    expect(parseWeekday('Sun.')).toBe(0)
    expect(parseWeekday('Mondays are hard')).toBeNull()
  })

  it('reads lists, ranges and words for several days', () => {
    expect(parseDays('Mon–Fri')).toEqual([1, 2, 3, 4, 5])
    expect(parseDays('Tue, Thu')).toEqual([2, 4])
    expect(parseDays('Tue & Thu')).toEqual([2, 4])
    expect(parseDays('Mon/Wed/Fri')).toEqual([1, 3, 5])
    expect(parseDays('Weekdays')).toEqual([1, 2, 3, 4, 5])
    expect(parseDays('Daily')).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(parseDays('Fri - Mon')).toEqual([0, 1, 5, 6])
    expect(parseDays('Room 204')).toEqual([])
    expect(parseDays('')).toEqual([])
  })

  it('formats days compactly, Monday first', () => {
    expect(formatDays([5, 1, 3])).toBe('Mon, Wed, Fri')
    expect(formatDays([1, 2, 3, 4, 5])).toBe('Mon–Fri')
    expect(formatDays([0, 6])).toBe('Sat, Sun')
  })
})

describe('parseTimeRange and parseTime', () => {
  it.each([
    ['09:00 – 10:30', '09:00', '10:30'],
    ['9:00 AM - 10:30 AM', '09:00', '10:30'],
    ['2:00 PM - 3:00 PM', '14:00', '15:00'],
    ['9.00-10.30', '09:00', '10:30'],
    ['0900-1030 hrs', '09:00', '10:30'],
    ['11-1', '11:00', '13:00'],
    ['2 to 4 pm', '14:00', '16:00'],
    ['10:30 - 12:30 pm', '10:30', '12:30'],
    ['11 am – 1 pm', '11:00', '13:00'],
    ['Period 3\n2:00-2:50', '14:00', '14:50'],
  ])('reads "%s"', (text, startTime, endTime) => {
    expect(parseTimeRange(text)).toEqual({ startTime, endTime })
  })

  it('ignores years, page ranges and backwards times', () => {
    expect(parseTimeRange('2026-2027')).toBeNull()
    expect(parseTimeRange('Pages 9-10 of the reader')).toBeNull()
    expect(parseTimeRange('10:00 - 09:00 am')).toBeNull()
    expect(parseTimeRange('Corporate Strategy')).toBeNull()
  })

  it('reads single times, treating 1–6 without am/pm as afternoon', () => {
    expect(parseTime('14:00')).toBe('14:00')
    expect(parseTime('2:00 PM')).toBe('14:00')
    expect(parseTime('4 pm')).toBe('16:00')
    expect(parseTime('2:30')).toBe('14:30')
    expect(parseTime('07:00')).toBe('07:00')
    expect(parseTime('Room 204')).toBeNull()
  })
})

describe('splitCell and guessCategory', () => {
  it('separates the class from its room', () => {
    expect(splitCell('Corporate Strategy\nRoom 204')).toEqual({ title: 'Corporate Strategy', location: 'Room 204' })
    expect(splitCell('Corporate Strategy (Room 204)')).toEqual({ title: 'Corporate Strategy', location: 'Room 204' })
    expect(splitCell('Digital Marketing (elective)\nRoom 301')).toEqual({ title: 'Digital Marketing (elective)', location: 'Room 301' })
    expect(splitCell('Yoga\nCampus lawn')).toEqual({ title: 'Yoga', location: 'Campus lawn' })
    expect(splitCell('Business Ethics')).toEqual({ title: 'Business Ethics', location: '' })
  })

  it('guesses a category from the name', () => {
    expect(guessCategory('Financial Modelling Lab')).toBe('lab')
    expect(guessCategory('Gym, strength training')).toBe('sport')
    expect(guessCategory('Team stand-up')).toBe('work')
    expect(guessCategory('Placement Prep Session')).toBe('session')
    expect(guessCategory('Corporate Strategy')).toBe('class')
  })
})

describe('analyseBlocks', () => {
  it('reads a weekly grid and an exam sheet from a workbook', async () => {
    const sheets = await readXlsx(fixture('../../public/samples/mba-timetable.xlsx'))
    const result = analyseBlocks(
      sheets.map((sheet) => ({ kind: 'table', rows: sheet.rows })),
      { today: TODAY },
    )

    expect(result.coveredDays).toEqual([1, 2, 3, 4, 5, 6])
    expect(result.classes.map(pick)).toEqual(
      expect.arrayContaining([
        { title: 'Corporate Strategy', daysOfWeek: [1, 3, 5], startTime: '09:00', endTime: '10:30', location: 'Room 204' },
        { title: 'Operations Management', daysOfWeek: [2, 4, 5], startTime: '11:00', endTime: '12:30', location: 'Room 204' },
        // A cell merged over two rows is one two-hour lab.
        { title: 'Financial Modelling Lab', daysOfWeek: [2, 4], startTime: '14:00', endTime: '16:00', location: 'Computer Lab 1' },
        { title: 'Digital Marketing (elective)', daysOfWeek: [6], startTime: '09:00', endTime: '10:30', location: 'Room 301' },
      ]),
    )
    expect(result.classes).toHaveLength(8)
    expect(result.classes.find((entry) => entry.title === 'Financial Modelling Lab').category).toBe('lab')
    expect(result.classes.some((entry) => /lunch/i.test(entry.title))).toBe(false)

    expect(result.items.map(({ type, title, date, startTime, endTime, location }) => ({ type, title, date, startTime, endTime, location }))).toEqual([
      { type: 'exam', title: 'Corporate Strategy end-term exam', date: '2027-01-18', startTime: '10:00', endTime: '13:00', location: 'Exam Hall A' },
      { type: 'exam', title: 'Business Analytics end-term exam', date: '2027-01-20', startTime: '10:00', endTime: '13:00', location: 'Computer Lab 2' },
      { type: 'exam', title: 'Marketing Management end-term exam', date: '2027-01-22', startTime: '14:00', endTime: '17:00', location: 'Exam Hall B' },
    ])
  })

  it('reads a partial grid and the dated notice around it in a Word document', async () => {
    const result = analyseBlocks(await readDocx(fixture('../test/fixtures/revised-timetable.docx')), { today: TODAY })

    expect(result.coveredDays).toEqual([1, 3, 5])
    expect(result.classes.map(pick)).toEqual([
      { title: 'Corporate Strategy', daysOfWeek: [1, 3, 5], startTime: '09:00', endTime: '10:30', location: 'Room 204' },
      { title: 'Marketing Management', daysOfWeek: [1], startTime: '11:00', endTime: '12:30', location: 'Room 118' },
      { title: 'Business Communication', daysOfWeek: [1, 3], startTime: '14:00', endTime: '15:00', location: 'Room 110' },
      { title: 'Operations Management', daysOfWeek: [5], startTime: '11:00', endTime: '12:30', location: 'Room 204' },
    ])
    expect(result.items).toHaveLength(1)
    expect(result.items[0]).toMatchObject({ type: 'exam', title: 'Business Analytics quiz', date: '2026-12-17', startTime: '16:30', location: 'Computer Lab 2' })
  })

  it('reads a list of routines with Day, Start and End columns', () => {
    const rows = parseCsv(new TextDecoder().decode(fixture('../test/fixtures/weekly-routine.csv')))
    const result = analyseBlocks([{ kind: 'table', rows }], { today: TODAY })

    expect(result.classes.map(({ title, category, daysOfWeek, startTime, endTime, location }) => ({ title, category, daysOfWeek, startTime, endTime, location }))).toEqual([
      { title: 'Team stand-up', category: 'work', daysOfWeek: [1, 2, 3, 4, 5], startTime: '09:30', endTime: '10:00', location: 'Zoom' },
      { title: 'Gym, strength training', category: 'sport', daysOfWeek: [2, 4], startTime: '18:00', endTime: '19:30', location: 'Fitness First' },
      { title: 'Badminton', category: 'sport', daysOfWeek: [6], startTime: '07:00', endTime: '08:00', location: 'Sports Complex, Court 3' },
    ])
    expect(result.items).toEqual([])
  })

  it('reads a grid with days down the side and periods across the top', () => {
    const rows = [
      ['Day', 'Period 1\n9:00-9:50', 'Period 2\n10:00-10:50', 'Period 3\n11:00-11:50'],
      ['Monday', 'Economics', 'Accounting\nRoom 12', 'Free'],
      ['Tuesday', 'Accounting\nRoom 12', 'Lunch', 'Economics'],
    ]
    const { classes, coveredDays } = analyseBlocks([{ kind: 'table', rows }], { today: TODAY })
    expect(coveredDays).toEqual([1, 2])
    expect(classes.map(pick)).toEqual([
      { title: 'Economics', daysOfWeek: [1], startTime: '09:00', endTime: '09:50', location: '' },
      { title: 'Accounting', daysOfWeek: [1], startTime: '10:00', endTime: '10:50', location: 'Room 12' },
      { title: 'Accounting', daysOfWeek: [2], startTime: '09:00', endTime: '09:50', location: 'Room 12' },
      { title: 'Economics', daysOfWeek: [2], startTime: '11:00', endTime: '11:50', location: '' },
    ])
  })

  it('ends a start-only slot at the next slot, and the last one after an hour', () => {
    const rows = [
      ['', 'Mon', 'Tue'],
      ['9:00', 'Statistics', ''],
      ['10:30', '', 'Law'],
    ]
    const { classes } = analyseBlocks([{ kind: 'table', rows }], { today: TODAY })
    expect(classes.map(pick)).toEqual([
      { title: 'Statistics', daysOfWeek: [1], startTime: '09:00', endTime: '10:30', location: '' },
      { title: 'Law', daysOfWeek: [2], startTime: '10:30', endTime: '11:30', location: '' },
    ])
  })

  it('reads timed lines of text, under weekday headings or with days in front', () => {
    const text = [
      'Monday',
      '9:00 - 10:30 Corporate Strategy (Room 204)',
      '11:00 - 12:30 Marketing Management',
      'Tuesday',
      '9:00 - 10:30 Business Analytics, Computer Lab 2',
      'Mon & Wed 18:00-19:00 Gym',
    ].join('\n')
    const { classes, items } = analyseBlocks([{ kind: 'text', text }], { today: TODAY })
    expect(classes.map(pick)).toEqual([
      { title: 'Corporate Strategy', daysOfWeek: [1], startTime: '09:00', endTime: '10:30', location: 'Room 204' },
      { title: 'Marketing Management', daysOfWeek: [1], startTime: '11:00', endTime: '12:30', location: '' },
      { title: 'Gym', daysOfWeek: [1, 3], startTime: '18:00', endTime: '19:00', location: '' },
      { title: 'Business Analytics', daysOfWeek: [2], startTime: '09:00', endTime: '10:30', location: 'Computer Lab 2' },
    ])
    // Weekday names in a timetable are not "next Monday".
    expect(items).toEqual([])
  })

  it('still finds dated items in an ordinary email', () => {
    const text = 'Subject: Mid-term exam\n\nThe Corporate Finance mid-term exam is on 18 December 2026 at 10:00 AM in Exam Hall B.'
    const { classes, items } = analyseBlocks([{ kind: 'text', text }], { today: TODAY })
    expect(classes).toEqual([])
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ type: 'exam', title: 'Corporate Finance mid-term exam', date: '2026-12-18', startTime: '10:00', location: 'Exam Hall B' })
  })
})

describe('tableToText', () => {
  it('writes merged cells once and joins separate start and end cells', () => {
    const rows = [
      ['Exams', 'Exams', 'Exams', 'Exams'],
      ['Subject', 'Date', 'Start', 'End'],
      ['Statistics', '2027-01-18', '10:00', '13:00'],
      ['Law', '2027-01-19', '14:00', '17:00'],
    ]
    expect(tableToText(rows, 'End-term schedule')).toBe(
      'End-term schedule\nExams\nSubject Date Start End\nStatistics 2027-01-18 10:00 – 13:00\nLaw 2027-01-19 14:00 – 17:00',
    )
  })

  it('keeps a single dated row apart from the header words', () => {
    expect(tableToText([['Task', 'Due'], ['Submit essay', '2027-01-05']])).toBe('Task Due\n\nSubmit essay 2027-01-05')
  })
})
