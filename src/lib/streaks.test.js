import { describe, expect, it } from 'vitest'
import { getCurrentStreak, getLongestStreak, isScheduledOn } from './streaks.js'

describe('getCurrentStreak (daily)', () => {
  it('counts back from today when today is checked in', () => {
    expect(getCurrentStreak(['2026-12-09', '2026-12-10', '2026-12-11'], '2026-12-11')).toBe(3)
  })

  it('keeps the streak alive while today is still open', () => {
    expect(getCurrentStreak(['2026-12-09', '2026-12-10'], '2026-12-11')).toBe(2)
  })

  it('breaks after a missed day', () => {
    expect(getCurrentStreak(['2026-12-08', '2026-12-09'], '2026-12-11')).toBe(0)
  })

  it('crosses month and year boundaries', () => {
    expect(getCurrentStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01')).toBe(3)
    expect(getCurrentStreak(['2027-02-27', '2027-02-28', '2027-03-01'], '2027-03-01')).toBe(3)
  })

  it('returns 0 for an empty log', () => {
    expect(getCurrentStreak([], '2026-12-11')).toBe(0)
  })
})

describe('getCurrentStreak (weekdays)', () => {
  // 2026-12-11 is a Friday; 2026-12-14 is the following Monday.
  it('skips weekends', () => {
    const log = ['2026-12-10', '2026-12-11', '2026-12-14']
    expect(getCurrentStreak(log, '2026-12-14', 'weekdays')).toBe(3)
  })

  it('is unaffected on a weekend day', () => {
    expect(getCurrentStreak(['2026-12-10', '2026-12-11'], '2026-12-13', 'weekdays')).toBe(2)
  })

  it('knows which days are scheduled', () => {
    expect(isScheduledOn('weekdays', '2026-12-12')).toBe(false)
    expect(isScheduledOn('weekdays', '2026-12-11')).toBe(true)
    expect(isScheduledOn('daily', '2026-12-12')).toBe(true)
  })
})

describe('getLongestStreak', () => {
  it('finds the longest run', () => {
    const log = ['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-09']
    expect(getLongestStreak(log)).toBe(3)
  })

  it('ignores duplicates and order', () => {
    expect(getLongestStreak(['2026-12-03', '2026-12-02', '2026-12-02', '2026-12-01'])).toBe(3)
  })
})
