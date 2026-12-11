import { describe, expect, it } from 'vitest'
import { formatCountdown, groupFixedEventsByDay, splitEventsByDate, validateEventInput, validateFixedEventInput } from './timetable.js'

const TODAY = '2026-12-11'

describe('validateFixedEventInput', () => {
  it('accepts a valid weekly class and normalises days', () => {
    const result = validateFixedEventInput({
      title: ' Strategy ',
      daysOfWeek: ['3', 1, 3],
      startTime: '09:00',
      endTime: '10:30',
      location: ' Room 204 ',
    })
    expect(result.isValid).toBe(true)
    expect(result.values).toMatchObject({ title: 'Strategy', category: 'class', daysOfWeek: [1, 3], location: 'Room 204' })
  })

  it('needs a name, a day and both times', () => {
    const { errors } = validateFixedEventInput({ title: '', daysOfWeek: [], startTime: '', endTime: '' })
    expect(Object.keys(errors).sort()).toEqual(['daysOfWeek', 'endTime', 'startTime', 'title'])
  })

  it('rejects an end time at or before the start', () => {
    expect(validateFixedEventInput({ title: 'Lab', daysOfWeek: [2], startTime: '14:00', endTime: '14:00' }).errors.endTime).toMatch(/after/)
    expect(validateFixedEventInput({ title: 'Lab', daysOfWeek: [2], startTime: '14:00', endTime: '09:00' }).isValid).toBe(false)
  })

  it('rejects malformed times', () => {
    expect(validateFixedEventInput({ title: 'Lab', daysOfWeek: [2], startTime: '25:00', endTime: '26:00' }).errors.startTime).toBe('Use a valid time.')
  })
})

describe('validateEventInput', () => {
  it('allows an all-day event without times', () => {
    const result = validateEventInput({ title: 'Convocation', type: 'event', date: '2027-02-01' })
    expect(result.isValid).toBe(true)
    expect(result.values).toMatchObject({ startTime: null, endTime: null, type: 'event' })
  })

  it('defaults unknown types to event', () => {
    expect(validateEventInput({ title: 'X', type: 'party', date: TODAY }).values.type).toBe('event')
    expect(validateEventInput({ title: 'X', type: 'exam', date: TODAY }).values.type).toBe('exam')
  })

  it('needs a date, and a start time when an end time is given', () => {
    const { errors } = validateEventInput({ title: 'Quiz', date: '', endTime: '11:00' })
    expect(errors.date).toBeDefined()
    expect(errors.startTime).toBe('Add a start time too.')
  })
})

describe('groupFixedEventsByDay', () => {
  it('lists Monday to Sunday with events sorted by start time', () => {
    const days = groupFixedEventsByDay([
      { id: 'late', daysOfWeek: [1], startTime: '14:00' },
      { id: 'early', daysOfWeek: [1, 0], startTime: '08:00' },
    ])
    expect(days.map((day) => day.short)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(days[0].events.map((event) => event.id)).toEqual(['early', 'late'])
    expect(days[6].events.map((event) => event.id)).toEqual(['early'])
    expect(days[3].events).toEqual([])
  })
})

describe('splitEventsByDate', () => {
  it('puts today in upcoming, soonest first; past is most recent first', () => {
    const events = [
      { id: 'next-week', date: '2026-12-18', startTime: null },
      { id: 'today-late', date: TODAY, startTime: '16:00' },
      { id: 'today-early', date: TODAY, startTime: '09:00' },
      { id: 'last-month', date: '2026-11-02' },
      { id: 'yesterday', date: '2026-12-10' },
    ]
    const { upcoming, past } = splitEventsByDate(events, TODAY)
    expect(upcoming.map((event) => event.id)).toEqual(['today-early', 'today-late', 'next-week'])
    expect(past.map((event) => event.id)).toEqual(['yesterday', 'last-month'])
  })
})

describe('formatCountdown', () => {
  it('describes days relative to today, across month and year ends', () => {
    expect(formatCountdown(TODAY, TODAY)).toBe('Today')
    expect(formatCountdown('2026-12-12', TODAY)).toBe('Tomorrow')
    expect(formatCountdown('2026-12-10', TODAY)).toBe('Yesterday')
    expect(formatCountdown('2027-01-14', TODAY)).toBe('in 34 days')
    expect(formatCountdown('2026-11-30', TODAY)).toBe('11 days ago')
  })
})
