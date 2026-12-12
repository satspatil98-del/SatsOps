import { describe, expect, it } from 'vitest'
import { diffClasses, diffItems, findCompareSource, getSourceKey, mergeEventChange } from './importDiff.js'

const TODAY = '2026-12-11'

const saved = (id, title, daysOfWeek, startTime, endTime, location, extra = {}) => ({
  id,
  title,
  category: 'class',
  daysOfWeek,
  startTime,
  endTime,
  location,
  source: 'manual',
  sourceFile: null,
  ...extra,
})

const EXISTING = [
  saved('cs', 'Corporate Strategy', [1, 3, 5], '09:00', '10:30', 'Room 204'),
  saved('mm', 'Marketing Management', [1, 3], '11:00', '12:30', 'Room 118'),
  saved('om', 'Operations Management', [2, 4, 5], '11:00', '12:30', 'Room 204'),
  saved('pp', 'Placement Prep Session', [5], '14:00', '15:30', 'Auditorium', { category: 'session' }),
  saved('fb', 'Football practice', [6], '17:00', '18:30', '', { category: 'sport' }),
]

const incoming = (title, daysOfWeek, startTime, endTime, location) => ({
  key: title,
  title,
  category: 'class',
  daysOfWeek,
  startTime,
  endTime,
  location,
})

const statusOf = (results) => Object.fromEntries(results.map((result) => [result.title, result.status]))

describe('findCompareSource', () => {
  it('matches the same name, or the same words without versions', () => {
    expect(findCompareSource('Timetable.xlsx', ['timetable.xlsx'])).toBe('timetable.xlsx')
    expect(findCompareSource('MBA-Timetable v2 (1).xlsx', ['notes.pdf', 'mba-timetable.xlsx'])).toBe('mba-timetable.xlsx')
    expect(findCompareSource('timetable final.pdf', ['exam-timetable.xlsx', 'timetable.xlsx'])).toBe('timetable.xlsx')
    expect(findCompareSource('revised timetable.docx', ['MBA timetable.xlsx'])).toBe('MBA timetable.xlsx')
  })

  it('never matches camera or screenshot names, or unrelated files', () => {
    expect(findCompareSource('IMG_2041.jpg', ['IMG_1999.jpg'])).toBeNull()
    expect(findCompareSource('Screenshot 2026-12-11 at 09.15.32.png', ['Screenshot 2026-12-01 at 10.00.00.png'])).toBeNull()
    expect(findCompareSource('budget.xlsx', ['timetable.xlsx'])).toBeNull()
  })

  it('treats typed-in records as their own source', () => {
    expect(getSourceKey({ source: 'manual', sourceFile: null })).toBe('manual')
    expect(getSourceKey({ source: 'file', sourceFile: 'timetable.xlsx' })).toBe('timetable.xlsx')
  })
})

describe('diffClasses', () => {
  it('marks saved classes unchanged, a moved class changed and the rest new', () => {
    const results = diffClasses(
      [
        incoming('Corporate Strategy', [1, 3, 5], '09:00', '10:30', 'Room 204'),
        incoming('Placement Prep Session', [3], '14:00', '15:00', 'Auditorium'),
        incoming('Business Communication', [1], '14:00', '15:00', 'Room 110'),
      ],
      EXISTING,
      { coveredDays: [1, 2, 3, 4, 5, 6] },
    )
    expect(statusOf(results)).toEqual({
      'Corporate Strategy': 'unchanged',
      'Placement Prep Session': 'changed',
      'Business Communication': 'new',
    })
    const changed = results.find((result) => result.status === 'changed')
    expect(changed).toMatchObject({ existingId: 'pp', daysOfWeek: [3], category: 'session' })
    expect(changed.previous.daysOfWeek).toEqual([5])
  })

  it('only compares the days a partial timetable covers', () => {
    // A revised Mon/Wed/Fri timetable: Tuesday and Thursday stay as they are.
    const results = diffClasses(
      [
        incoming('Corporate Strategy', [1, 3, 5], '09:00', '10:30', 'Room 204'),
        incoming('Marketing Management', [1], '11:00', '12:30', 'Room 118'),
        incoming('Operations Management', [5], '11:00', '12:30', 'Room 204'),
      ],
      EXISTING,
      { coveredDays: [1, 3, 5] },
    )
    expect(statusOf(results)).toEqual({
      'Corporate Strategy': 'unchanged',
      'Marketing Management': 'changed',
      'Operations Management': 'unchanged',
    })
    expect(results.find((result) => result.title === 'Marketing Management').daysOfWeek).toEqual([1])
    // Nothing is removed unless the user compares with an earlier upload.
    expect(results.some((result) => result.status === 'removed')).toBe(false)
  })

  it('keeps uncovered days when a class changes', () => {
    const [result] = diffClasses([incoming('Operations Management', [5], '15:00', '16:30', 'Room 204')], EXISTING, {
      coveredDays: [1, 3, 5],
    })
    expect(result).toMatchObject({ status: 'changed', existingId: 'om', daysOfWeek: [2, 4, 5], startTime: '15:00' })
  })

  it('suggests removals when compared with an earlier source, only on covered days', () => {
    const results = diffClasses(
      [incoming('Corporate Strategy', [1, 3, 5], '09:00', '10:30', 'Room 204')],
      EXISTING,
      { compareSource: 'manual', coveredDays: [1, 3, 5] },
    )
    const removed = results.filter((result) => result.status === 'removed')
    expect(removed.map((result) => [result.title, result.remainingDays])).toEqual([
      ['Marketing Management', []],
      ['Operations Management', [2, 4]],
      ['Placement Prep Session', []],
    ])
  })

  it('compares changes only with the chosen source', () => {
    const existing = [
      ...EXISTING,
      saved('f1', 'Business Ethics', [2], '10:00', '11:00', 'Room 5', { source: 'file', sourceFile: 'term-1.xlsx' }),
    ]
    const results = diffClasses([incoming('Business Ethics', [2], '12:00', '13:00', 'Room 5')], existing, {
      compareSource: 'term-1.xlsx',
      coveredDays: [1, 2, 3, 4, 5],
    })
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({ status: 'changed', existingId: 'f1' })
  })
})

describe('diffItems', () => {
  const events = [
    { id: 'quiz', title: 'Business Analytics quiz', type: 'exam', date: '2026-12-15', startTime: '16:30', endTime: '17:15', location: 'Computer Lab 2' },
    { id: 'talk', title: 'Guest lecture', type: 'event', date: '2026-12-13', startTime: null, endTime: null, location: '' },
  ]
  const tasks = [{ id: 't1', title: 'Submit marketing plan', dueDate: '2026-12-18' }]
  const item = (type, title, date, extra = {}) => ({ key: title, type, title, date, startTime: null, endTime: null, location: null, ...extra })

  it('treats a moved exam as a change to the saved one', () => {
    const [result] = diffItems([item('exam', 'Business Analytics Quiz', '2026-12-17', { startTime: '16:30' })], { events, tasks, today: TODAY })
    expect(result).toMatchObject({ status: 'changed', existingId: 'quiz' })
    expect(result.previous.date).toBe('2026-12-15')
  })

  it('marks known items unchanged, even when the upload has fewer details', () => {
    const results = diffItems(
      [item('exam', 'Business Analytics quiz', '2026-12-15', { startTime: '16:30' }), item('task', 'Submit marketing plan', '2026-12-18')],
      { events, tasks, today: TODAY },
    )
    expect(results.map((result) => result.status)).toEqual(['unchanged', 'unchanged'])
  })

  it('marks a new time on the same date as a change', () => {
    const [result] = diffItems([item('event', 'Guest lecture', '2026-12-13', { startTime: '15:00' })], { events, tasks, today: TODAY })
    expect(result.status).toBe('changed')
  })

  it('adds as new when the match is ambiguous or past', () => {
    const results = diffItems(
      [item('exam', 'Business Analytics quiz', '2026-12-17'), item('exam', 'Business Analytics quiz', '2026-12-24')],
      { events, tasks, today: TODAY },
    )
    expect(results.map((result) => result.status)).toEqual(['new', 'new'])
    const [late] = diffItems([item('exam', 'Business Analytics quiz', '2026-12-20')], { events, tasks, today: '2026-12-16' })
    expect(late.status).toBe('new')
  })

  it('keeps the old length when only a new start time is given', () => {
    expect(mergeEventChange({ date: '2026-12-17', startTime: '16:30', endTime: null, location: '' }, events[0])).toEqual({
      date: '2026-12-17',
      startTime: '16:30',
      endTime: '17:15',
      location: 'Computer Lab 2',
    })
    expect(mergeEventChange({ date: '2026-12-17', startTime: '10:00', endTime: null, location: 'Hall A' }, events[0])).toEqual({
      date: '2026-12-17',
      startTime: '10:00',
      endTime: '10:45',
      location: 'Hall A',
    })
  })
})
