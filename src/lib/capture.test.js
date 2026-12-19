import { describe, expect, it } from 'vitest'
import { buildRevisionDates, extractItems, findExplicitDates, findTimes } from './capture.js'

// Friday 11 December 2026
const TODAY = '2026-12-11'
const extract = (text) => extractItems(text, { today: TODAY, occupationType: 'student' })
const flagCodes = (item) => item.flags.map((flag) => flag.code)

describe('extractItems: real-world inputs', () => {
  it('reads an exam from an email screenshot (OCR line-wrapped)', () => {
    const text = `Subject: Mid-term examination schedule - Corporate Finance
From: Exam Cell <examcell@college.edu>
Sent: Wednesday, 9 December 2026 10:15
To: MBA 2026 Batch

Dear students,
This is to inform you that the mid-term examination for Corporate
Finance will be held on 18th December 2026 from 10:00 AM to 1:00 PM
in Exam Hall B. Please carry your ID cards.`

    const items = extract(text)
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      type: 'exam',
      title: 'Corporate Finance mid-term exam',
      date: '2026-12-18',
      startTime: '10:00',
      endTime: '13:00',
      location: 'Exam Hall B',
      priority: 1,
      category: 'Academics',
    })
    expect(items[0].flags).toEqual([])
  })

  it('reads a structured notice with labelled lines', () => {
    const text = `Corporate Finance – Mid-term Examination
Date: 18 December 2026
Time: 10:00 AM – 1:00 PM
Venue: Seminar Hall 2`

    expect(extract(text)[0]).toMatchObject({
      type: 'exam',
      title: 'Corporate Finance mid-term exam',
      date: '2026-12-18',
      startTime: '10:00',
      endTime: '13:00',
      location: 'Seminar Hall 2',
    })
  })

  it('splits an exam timetable into one item per row', () => {
    const text = `End-term exam timetable
Corporate Finance 18/12/2026 10:00 AM - 1:00 PM
Marketing Management 21/12/2026 2:00 PM - 5:00 PM
Business Analytics 23/12/2026 10:00 AM - 1:00 PM`

    const items = extract(text)
    expect(items.map((item) => [item.title, item.date, item.startTime, item.endTime])).toEqual([
      ['Corporate Finance end-term exam', '2026-12-18', '10:00', '13:00'],
      ['Marketing Management end-term exam', '2026-12-21', '14:00', '17:00'],
      ['Business Analytics end-term exam', '2026-12-23', '10:00', '13:00'],
    ])
    expect(items.every((item) => item.type === 'exam')).toBe(true)
  })

  it('reads a submission deadline as a task', () => {
    const items = extract('Reminder: Submit the Operations project report by 15 Dec, 11:59 pm.')
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      type: 'task',
      title: 'Submit Operations project report',
      date: '2026-12-15',
      startTime: '23:59',
      priority: 2,
    })
    expect(flagCodes(items[0])).toEqual(['year-assumed'])
  })

  it('resolves relative dates against the email’s sent date', () => {
    const text = `Sent: Monday, 7 December 2026 09:00
Your placement interview with Deloitte is tomorrow at 3 pm.`
    expect(extract(text)[0]).toMatchObject({
      type: 'event',
      date: '2026-12-08',
      startTime: '15:00',
      category: 'Placements',
    })
  })

  it('resolves "next Friday" from today and flags it for review', () => {
    const [item] = extract('Group presentation for Marketing next Friday at 2 pm')
    expect(item).toMatchObject({ type: 'event', title: 'Group presentation for Marketing', date: '2026-12-18', startTime: '14:00' })
    expect(flagCodes(item)).toContain('relative-date')
  })

  it('flags exams with no time, and dates already past', () => {
    const [item] = extract('Viva for Strategy Project on 2 December 2026')
    expect(item.type).toBe('exam')
    expect(flagCodes(item)).toEqual(expect.arrayContaining(['past-date', 'no-time']))
  })

  it('returns nothing when no date is present', () => {
    expect(extract('Please carry your ID cards to every exam.')).toEqual([])
    expect(extract('')).toEqual([])
  })
})

describe('findExplicitDates', () => {
  const keys = (text) => findExplicitDates(text, TODAY).map((date) => date.dateKey)

  it.each([
    ['18 December 2026', '2026-12-18'],
    ['18th of December, 2026', '2026-12-18'],
    ['December 18, 2026', '2026-12-18'],
    ['Dec 18', '2026-12-18'],
    ['18-Dec-2026', '2026-12-18'],
    ['18/12/2026', '2026-12-18'],
    ['18.12.26', '2026-12-18'],
    ['2026-12-18', '2026-12-18'],
    ['5 Jan', '2027-01-05'],
  ])('reads "%s"', (text, expected) => {
    expect(keys(text)).toEqual([expected])
  })

  it('reads numeric dates day-first and flags ambiguous ones', () => {
    const [date] = findExplicitDates('05/06/2027', TODAY)
    expect(date.dateKey).toBe('2027-06-05')
    expect(date.flags).toContain('day-month-order')
  })

  it('ignores times, ranges and invalid dates', () => {
    expect(keys('9.05 am')).toEqual([])
    expect(keys('1-2 pm')).toEqual([])
    expect(keys('31/02/2027')).toEqual([])
    expect(keys('you may 10 times')).toEqual([])
  })
})

describe('findTimes', () => {
  it.each([
    ['10:00 AM to 1:00 PM', { startTime: '10:00', endTime: '13:00' }],
    ['2-5 pm', { startTime: '14:00', endTime: '17:00' }],
    ['11 to 1 pm', { startTime: '11:00', endTime: '13:00' }],
    ['14:30 – 17:30', { startTime: '14:30', endTime: '17:30' }],
    ['at 9.30 a.m.', { startTime: '09:30', endTime: null }],
    ['12 pm', { startTime: '12:00', endTime: null }],
    ['reporting time 08:45', { startTime: '08:45', endTime: null }],
  ])('reads "%s"', (text, expected) => {
    expect(findTimes(text)).toEqual(expected)
  })

  it('returns null without a time', () => {
    expect(findTimes('Room 204')).toBeNull()
  })
})

describe('buildRevisionDates', () => {
  it('plans sessions 5, 3 and 1 days before, skipping the past', () => {
    expect(buildRevisionDates('2026-12-18', TODAY)).toEqual(['2026-12-13', '2026-12-15', '2026-12-17'])
    expect(buildRevisionDates('2026-12-14', TODAY)).toEqual(['2026-12-11', '2026-12-13'])
    expect(buildRevisionDates('2026-12-11', TODAY)).toEqual([])
  })
})

describe('extractItems: passive deadlines', () => {
  it('turns "X must be submitted by" into "Submit X"', () => {
    const [item] = extract('The Strategic Management project report must be submitted by 8 January 2027, 11:59 PM on the LMS.')
    expect(item).toMatchObject({ type: 'task', title: 'Submit Strategic Management project report', date: '2027-01-08' })
  })

  it('lower-cases a sentence-initial common noun', () => {
    const [item] = extract('Fee receipts should be uploaded on 20 Dec 2026.')
    expect(item.title).toBe('Upload fee receipts')
  })

  it('handles multi-word verbs', () => {
    const [item] = extract('The feedback form needs to be filled  in by 15/12/2026.')
    expect(item.title).toBe('Fill in feedback form')
  })
})

describe('extractItems: the bundled sample email', () => {
  it('finds two exams and two tasks with the right details', async () => {
    const { SAMPLE_EMAIL_TEXT } = await import('../test/fixtures/sampleEmail.js')
    const items = extract(SAMPLE_EMAIL_TEXT)
    expect(items.map(({ type, title, date, startTime, endTime, location }) => ({ type, title, date, startTime, endTime, location }))).toEqual([
      { type: 'exam', title: 'Corporate Finance end-term exam', date: '2027-01-14', startTime: '10:00', endTime: '13:00', location: 'Exam Hall B' },
      { type: 'exam', title: 'Marketing Analytics end-term exam', date: '2027-01-18', startTime: '14:00', endTime: '16:00', location: 'Computer Lab 2' },
      { type: 'task', title: 'Submit Strategic Management project report', date: '2027-01-08', startTime: '23:59', endTime: null, location: null },
      { type: 'task', title: 'Collect hall tickets', date: '2026-12-14', startTime: null, endTime: null, location: null },
    ])
    expect(flagCodes(items[3])).toEqual(['relative-date'])
  })
})

describe('extractItems: email screenshots from a phone', () => {
  // Made up. Read from a dark-mode screenshot: the status bar first, a raised
  // "th" read as a mark, and lines that only add details to the talk.
  const PHONE_EMAIL = `9:41 © ul ul = @
Guest Talk | Northwind Labs
Placement Cell Yesterday
To Placement Cell, + 3
Dear All,
Northwind Labs will conduct a Guest Talk on 15th January 2027,
at 11:15 AM
Venue: 204
Registration Link: Fill in form (Deadline: 14" January 2027, 6
PM)
Reporting Time: 15™ January 2027, at 11:00 AM
Dress Code: Formals
Regards,
Placement Cell`

  it('finds the talk and the sign-up deadline, not the reporting time', () => {
    const items = extract(PHONE_EMAIL)
    expect(items.map(({ type, title, date, startTime, location, category }) => ({ type, title, date, startTime, location, category }))).toEqual([
      { type: 'event', title: 'Northwind Labs Guest Talk', date: '2027-01-15', startTime: '11:15', location: '204', category: 'Placements' },
      { type: 'task', title: 'Fill in the registration form', date: '2027-01-14', startTime: '18:00', location: null, category: 'Placements' },
    ])
    expect(items[0].flags).toEqual([])
  })

  it('reads a raised "th" that OCR turned into a mark', () => {
    for (const day of ['19!"', '19™', '19"', '19 th', "19'"]) {
      expect(extract(`Seminar on ${day} December 2026`).map((item) => item.date)).toEqual(['2026-12-19'])
    }
  })

  it('ignores the clock in a phone’s status bar, but not a time that starts a line', () => {
    expect(extract('9:41 ul = @\nTeam meeting on 18 December 2026')[0].startTime).toBeNull()
    expect(extract('10:30 Team call\n18 December 2026')[0].startTime).toBe('10:30')
  })

  it('names who runs an event: "A will be conducted by B" and "B will host A"', () => {
    const passive = extract('This is to inform you that a Pre-Placement Talk will be conducted by Fabrikam on 18 December 2026 at 4 PM in Room 12.')
    expect(passive[0]).toMatchObject({ type: 'event', title: 'Fabrikam Pre-Placement Talk', startTime: '16:00', location: 'Room 12' })
    expect(extract('Dear all, Contoso Labs will host a webinar on 18 December 2026.')[0].title).toBe('Contoso Labs webinar')
    expect(extract('We will conduct a mock interview on 18 December 2026 at 4 PM.')[0].title).toBe('Mock interview')
  })

  it('keeps a bracketed deadline from turning an event into a task', () => {
    expect(extract('Workshop on 18 December 2026 (registration deadline: 16 December 2026)')[0]).toMatchObject({
      type: 'event',
      title: 'Workshop',
      date: '2026-12-18',
    })
  })

  it('ends the venue and the title where the next labelled detail starts', () => {
    expect(extract('Team meeting on 18 December 2026\nVenue: 312 Dress Code: Formals')[0]).toMatchObject({
      title: 'Team meeting',
      location: '312',
    })
  })
})
