import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EXAM_GRID_AFTER, EXAM_GRID_HEADING, EXAM_GRID_ROWS } from '../test/fixtures/examGrid.js'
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
  readDateCell,
  readExamGrid,
  splitCell,
  tableToText,
  tidySubject,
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

describe('readExamGrid', () => {
  const read = (rows = EXAM_GRID_ROWS, context = EXAM_GRID_HEADING) => readExamGrid(rows, { today: TODAY, context })
  const summary = ({ type, title, date, startTime, endTime }) => [type, title, date, startTime, endTime]

  it('makes one exam per filled slot, timed by its column heading', () => {
    expect(read().items.map(summary)).toEqual([
      ['exam', 'Corporate Valuation and Restructuring final exam', '2026-12-14', '12:00', '14:00'],
      ['exam', 'Negotiation Skills final exam', '2026-12-14', '15:30', '17:30'],
      ['exam', 'Design Thinking Lab & Innovation final exam', '2026-12-14', '15:30', '17:30'],
      ['exam', 'Business Valuation final exam', '2026-12-15', '12:00', '14:00'],
      ['exam', 'Retail Analytics final exam', '2026-12-15', '15:30', '17:30'],
      ['exam', 'Platform Business Models final exam', '2026-12-16', '12:00', '14:00'],
      ['exam', 'Climate Finance final exam', '2027-01-11', '12:00', '14:00'],
      ['exam', 'Brand Strategy final exam', '2027-01-11', '15:30', '17:30'],
      ['exam', 'Public Economics final exam', '2027-01-15', '09:00', '11:00'],
      ['exam', 'Bond Markets final exam', '2027-01-15', '12:00', '14:00'],
      // Two electives in one slot; the empty date cell belongs to the row above.
      ['exam', 'Risk Management final exam', '2027-01-15', '12:00', '14:00'],
      ['exam', 'Treasury Management final exam', '2027-01-15', '12:00', '14:00'],
    ])
  })

  it('keeps where each exam was found and flags nothing that reads cleanly', () => {
    const [first] = read().items
    expect(first.sourceText).toBe('onday, 14 December, 2026 · 12:00 pm to 2:00 pm · Corporate Valuation and Restructuring (701FI0E011)')
    expect(first.flags).toEqual([])
    expect(first).toMatchObject({ priority: 1, category: 'Academics' })
  })

  it('flags a date it could not read instead of guessing silently', () => {
    const rows = [...EXAM_GRID_ROWS.slice(0, 5), ['Wednesday, ?? Decem', '', 'Business Law (701LW0E001)', '']]
    const law = read(rows).items.find((item) => item.title.startsWith('Business Law'))
    expect(law.date).toBe('2026-12-15')
    expect(law.flags.map((flag) => flag.code)).toEqual(['unread-date'])
    expect(law.flags[0].message).toBe('This row’s date couldn’t be read, so Tuesday, 15 December from the row above was used. Check it.')
  })

  it('reads a grid of events when nothing says exam, and leaves other tables alone', () => {
    const events = read(EXAM_GRID_ROWS.map((row) => row.map((cell) => cell.replace('TIMING & SUBJECT', 'SLOT'))), 'Club fair stalls')
    expect(events.items[0]).toMatchObject({ type: 'event', title: 'Corporate Valuation and Restructuring' })
    // One exam per row with a Subject column: extractItems reads those.
    expect(read([['Subject', 'Date', 'Time'], ['Statistics', '18 Jan 2027', '10:00–13:00'], ['Law', '19 Jan 2027', '14:00–17:00']])).toBeNull()
    expect(read([['Day', 'Mon'], ['9:00', 'Maths']])).toBeNull()
  })

  it('reads a grid turned on its side through analyseBlocks', () => {
    const sideways = EXAM_GRID_ROWS[0].map((_, column) => EXAM_GRID_ROWS.map((row) => row[column]))
    const { items } = analyseBlocks([{ kind: 'text', text: EXAM_GRID_HEADING }, { kind: 'table', rows: sideways }], { today: TODAY })
    expect(items).toHaveLength(12)
    expect(items[0]).toMatchObject({ title: 'Corporate Valuation and Restructuring final exam', date: '2026-12-14', startTime: '12:00' })
  })
})

describe('readDateCell', () => {
  it('mends OCR slips in the date', () => {
    expect(readDateCell('Friday, 1S January, 2027', TODAY)).toEqual({ dateKey: '2027-01-15', flags: [] })
    expect(readDateCell('Wednesday, 16 Decmber, 2026', TODAY)).toEqual({ dateKey: '2026-12-16', flags: [] })
    expect(readDateCell('ursday, 17 December, 2026', TODAY)).toEqual({ dateKey: '2026-12-17', flags: [] })
    expect(readDateCell('', TODAY)).toBeNull()
    expect(readDateCell('DAY & DATE', TODAY)).toBeNull()
  })

  it('flags a weekday that does not match the date', () => {
    expect(readDateCell('Friday, 6 January, 2027', TODAY)).toEqual({ dateKey: '2027-01-06', flags: ['weekday-mismatch'] })
  })
})

describe('tidySubject', () => {
  it('drops course codes and footnote marks and joins wrapped lines', () => {
    expect(tidySubject('Corporate Valuation and\nRestructuring (701FI0E011)')).toBe('Corporate Valuation and Restructuring')
    expect(tidySubject('Retail Analytics (701MK0E029')).toBe('Retail Analytics')
    expect(tidySubject('Supply Chain Strategy :033)')).toBe('Supply Chain Strategy')
    expect(tidySubject('[Business Valuation')).toBe('Business Valuation')
    expect(tidySubject('Disrup-\ntion Lab')).toBe('Disruption Lab')
    expect(tidySubject('B2C Commerce (701MK0E028)')).toBe('B2C Commerce')
  })

  it('turns capitals into title case, keeping short acronyms', () => {
    expect(tidySubject('LABOUR ECONOMICS#')).toBe('Labour Economics')
    expect(tidySubject('MARKETING AND THE\nDIGITAL CONSUMER')).toBe('Marketing and the Digital Consumer')
    expect(tidySubject('Al-DRIVEN MARKETING: ANALYTICS')).toBe('AI-Driven Marketing: Analytics')
  })
})

describe('analyseBlocks with an exam grid', () => {
  it('reads every exam and skips the date the sheet was issued', () => {
    const { items, classes } = analyseBlocks(
      [
        { kind: 'text', text: EXAM_GRID_HEADING },
        { kind: 'table', rows: EXAM_GRID_ROWS },
        { kind: 'text', text: EXAM_GRID_AFTER },
      ],
      { today: TODAY },
    )
    expect(classes).toEqual([])
    expect(items).toHaveLength(12)
    expect(items.every((item) => item.type === 'exam' && item.date >= TODAY)).toBe(true)
    expect(new Set(items.map((item) => item.key)).size).toBe(12)
    expect(items.map((item) => item.date)).toEqual([...items.map((item) => item.date)].sort())
  })

  it('keeps a real deadline in the heading', () => {
    const heading = `${EXAM_GRID_HEADING}\n\nSubmit the hostel form by 18 December 2026.`
    const { items } = analyseBlocks([{ kind: 'text', text: heading }, { kind: 'table', rows: EXAM_GRID_ROWS }], { today: TODAY })
    expect(items).toHaveLength(13)
    expect(items.find((item) => item.date === '2026-12-18')).toMatchObject({ type: 'task', title: 'Submit hostel form' })
  })
})
