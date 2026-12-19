import { describe, expect, it } from 'vitest'
import {
  addDays,
  isDateKey,
  diffInDays,
  formatDuration,
  formatMonth,
  formatRelativeDay,
  lastNDays,
  minutesToTime,
  timeToMinutes,
  toDateKey,
} from './dates.js'

describe('date keys', () => {
  it('formats local dates as YYYY-MM-DD', () => {
    expect(toDateKey(new Date(2026, 0, 5))).toBe('2026-01-05')
  })

  it('adds days across month, year and leap boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
    expect(addDays('2026-12-11', -11)).toBe('2026-11-30')
  })

  it('measures whole days between keys', () => {
    expect(diffInDays('2026-12-11', '2026-12-25')).toBe(14)
    expect(diffInDays('2026-12-11', '2026-12-10')).toBe(-1)
  })

  it('lists the last N days oldest first', () => {
    expect(lastNDays('2026-12-02', 3)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02'])
  })
})

describe('times and durations', () => {
  it('converts between HH:mm and minutes', () => {
    expect(timeToMinutes('09:30')).toBe(570)
    expect(minutesToTime(570)).toBe('09:30')
    expect(minutesToTime(0)).toBe('00:00')
  })

  it.each([
    [0, '0m'],
    [45, '45m'],
    [60, '1h'],
    [75, '1h 15m'],
    [200, '3h 20m'],
  ])('formats %i minutes as %s', (minutes, label) => {
    expect(formatDuration(minutes)).toBe(label)
  })
})

describe('formatRelativeDay', () => {
  it('uses friendly labels near today', () => {
    expect(formatRelativeDay('2026-12-11', '2026-12-11')).toBe('Today')
    expect(formatRelativeDay('2026-12-12', '2026-12-11')).toBe('Tomorrow')
    expect(formatRelativeDay('2026-12-10', '2026-12-11')).toBe('Yesterday')
    expect(formatRelativeDay('2026-12-07', '2026-12-11')).toBe('4 days ago')
  })
})

describe('isDateKey', () => {
  it('accepts real calendar dates only', () => {
    expect(isDateKey('2026-12-07')).toBe(true)
    expect(isDateKey('2028-02-29')).toBe(true)
    expect(isDateKey('2026-02-29')).toBe(false)
    expect(isDateKey('2026-13-01')).toBe(false)
    expect(isDateKey('7/12/2026')).toBe(false)
    expect(isDateKey('')).toBe(false)
    expect(isDateKey(null)).toBe(false)
  })
})

describe('formatMonth', () => {
  it('names a month in full', () => {
    expect(formatMonth('2027-01')).toBe('January 2027')
  })
})
