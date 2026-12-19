import { describe, expect, it } from 'vitest'
import {
  formatCountdown,
  getFixedEventStart,
  getFixedEventStatus,
  getStopDay,
  groupFixedEventsByDay,
  isFixedEventActiveOn,
  splitEventsByDate,
  validateEventInput,
  validateFixedEventInput,
} from './timetable.js'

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

  const GYM = { title: 'Lower body', category: 'session', daysOfWeek: [6], startTime: '18:00', endTime: '20:00' }

  it('keeps the first and last day from the form; the last day is optional', () => {
    expect(validateFixedEventInput({ ...GYM, validFrom: '2026-12-07', validTo: '' }).values).toMatchObject({ validFrom: '2026-12-07', validTo: null })
    expect(validateFixedEventInput({ ...GYM, validFrom: '2026-12-07', validTo: '2027-03-31' }).values.validTo).toBe('2027-03-31')
  })

  it('needs a real first day and a last day on or after it', () => {
    expect(validateFixedEventInput({ ...GYM, validFrom: '' }).errors.validFrom).toBe('Choose the first day.')
    expect(validateFixedEventInput({ ...GYM, validFrom: '2026-02-30' }).errors.validFrom).toBe('Choose the first day.')
    expect(validateFixedEventInput({ ...GYM, validFrom: '2026-12-07', validTo: '2026-12-06' }).errors.validTo).toBe('The last day can’t be before the first day.')
    expect(validateFixedEventInput({ ...GYM, validFrom: '2026-12-07', validTo: '2026-12-07' }).isValid).toBe(true)
  })

  it('leaves the dates alone for imported drafts, which don’t send them', () => {
    const result = validateFixedEventInput(GYM)
    expect(result.isValid).toBe(true)
    expect('validFrom' in result.values).toBe(false)
  })
})

describe('first and last day of a weekly commitment', () => {
  const added = (createdAt, extra = {}) => ({ ...GYM_ITEM, createdAt, ...extra })
  const GYM_ITEM = { id: 'gym', daysOfWeek: [6], validFrom: null, validTo: null }

  it('starts on its first day, or on the day it was added when it has none', () => {
    expect(getFixedEventStart(added('2026-12-12T10:00:00.000Z', { validFrom: '2026-12-07' }))).toBe('2026-12-07')
    expect(getFixedEventStart(added(new Date(2026, 11, 7, 18, 30).toISOString()))).toBe('2026-12-07')
    expect(getFixedEventStart(added(undefined))).toBeNull()
    expect(getFixedEventStart(added('not a date'))).toBeNull()
  })

  it('runs from its first day to its last, inclusive', () => {
    const gym = added(new Date(2026, 11, 7, 9).toISOString(), { validTo: '2027-01-30' })
    expect(isFixedEventActiveOn(gym, '2026-12-05')).toBe(false) // the Saturday before it was added
    expect(isFixedEventActiveOn(gym, '2026-12-07')).toBe(true)
    expect(isFixedEventActiveOn(gym, '2027-01-30')).toBe(true)
    expect(isFixedEventActiveOn(gym, '2027-01-31')).toBe(false)
    expect(isFixedEventActiveOn({ ...GYM_ITEM }, '2020-01-01')).toBe(true) // nothing known: always
  })

  it('says whether it is upcoming, running or ended', () => {
    const gym = added(new Date(2026, 11, 7, 9).toISOString(), { validFrom: '2026-12-14', validTo: '2027-01-30' })
    expect(getFixedEventStatus(gym, TODAY)).toBe('upcoming')
    expect(getFixedEventStatus(gym, '2026-12-14')).toBe('active')
    expect(getFixedEventStatus(gym, '2027-02-01')).toBe('ended')
  })

  describe('stopping it from today keeps the sessions that have happened', () => {
    const gym = { ...GYM_ITEM, startTime: '18:00', endTime: '20:00', validFrom: '2026-12-07' }
    const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute)

    it('keeps up to yesterday when today’s session hasn’t started', () => {
      expect(getStopDay(gym, at(19, 14, 38))).toBe('2026-12-18') // Sat 19 Dec, gym at 6 pm
      expect(getStopDay(gym, at(21, 9))).toBe('2026-12-20') // a Monday: no gym today
    })

    it('keeps today when today’s session has already started', () => {
      expect(getStopDay(gym, at(19, 18))).toBe('2026-12-19')
      expect(getStopDay(gym, at(19, 21, 15))).toBe('2026-12-19')
    })

    it('has nothing to keep before the first session', () => {
      expect(getStopDay(gym, at(9, 10))).toBeNull() // Wed 9 Dec: first Saturday not reached
      expect(getStopDay({ ...gym, validFrom: '2026-12-19' }, at(19, 10))).toBeNull() // starts today, later on
      expect(getStopDay({ ...gym, validFrom: '2026-12-19' }, at(19, 18, 30))).toBe('2026-12-19')
    })

    it('has nothing to do for one that starts later or has ended', () => {
      expect(getStopDay({ ...gym, validFrom: '2026-12-26' }, at(19, 10))).toBeNull()
      expect(getStopDay({ ...gym, validTo: '2026-12-12' }, at(19, 10))).toBeNull()
    })

    it('uses the day it was added when it has no first day, and stops one with nothing known', () => {
      const old = { ...gym, validFrom: null, createdAt: at(12, 8).toISOString() }
      expect(getStopDay(old, at(19, 10))).toBe('2026-12-18') // Sat 12 Dec happened
      expect(getStopDay({ ...gym, validFrom: null }, at(19, 10))).toBe('2026-12-18')
    })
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
