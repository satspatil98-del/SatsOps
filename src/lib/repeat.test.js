import { describe, expect, it } from 'vitest'
import {
  describeRepeat,
  formatOrdinal,
  getNextOpenOccurrenceDate,
  getTaskListItems,
  getTasksOnDate,
  getTasksWithDoneOccurrences,
  getTodaysOccurrence,
  isRepeating,
  occursOn,
  toOccurrence,
} from './repeat.js'
import { getTasksForToday, getUpcomingTasks, groupTasksByDue } from './tasks.js'

// Mon 14 Dec 2026 is a Monday.
const series = (repeat, extra = {}) => ({
  id: 'report',
  title: 'Weekly report',
  priority: 2,
  category: 'Work',
  dueDate: '2026-12-14',
  status: 'todo',
  completedAt: null,
  repeat,
  completions: {},
  ...extra,
})
const onMondays = (extra) => series({ every: 'week', daysOfWeek: [1] }, extra)
const daily = (extra) => series({ every: 'day' }, extra)

describe('which days a repeating task falls on', () => {
  it('every day, from its first day', () => {
    expect(occursOn(daily(), '2026-12-13')).toBe(false)
    expect(occursOn(daily(), '2026-12-14')).toBe(true)
    expect(occursOn(daily(), '2027-03-01')).toBe(true)
  })

  it('every weekday skips Saturday and Sunday', () => {
    const task = series({ every: 'weekday' })
    expect(['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21'].map((day) => occursOn(task, day))).toEqual([true, false, false, true])
  })

  it('every week on the chosen days', () => {
    const task = series({ every: 'week', daysOfWeek: [1, 4] })
    expect(['2026-12-14', '2026-12-15', '2026-12-17', '2026-12-21'].map((day) => occursOn(task, day))).toEqual([true, false, true, true])
  })

  it('every month on a date, and on the last day of shorter months', () => {
    const fifth = series({ every: 'month', dayOfMonth: 5 }, { dueDate: '2026-12-05' })
    expect(occursOn(fifth, '2027-01-05')).toBe(true)
    expect(occursOn(fifth, '2027-01-06')).toBe(false)
    const monthEnd = series({ every: 'month', dayOfMonth: 31 }, { dueDate: '2027-01-31' })
    expect(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-04-29'].map((day) => occursOn(monthEnd, day))).toEqual([
      true,
      true,
      true,
      true,
      false,
    ])
  })

  it('a one-time task never repeats', () => {
    const oneTime = { ...daily(), repeat: null }
    expect(isRepeating(oneTime)).toBe(false)
    expect(occursOn(oneTime, '2026-12-14')).toBe(false)
  })

  it('describes the rule in plain words', () => {
    expect(describeRepeat({ every: 'day' })).toBe('Every day')
    expect(describeRepeat({ every: 'weekday' })).toBe('Every weekday')
    expect(describeRepeat({ every: 'week', daysOfWeek: [1] })).toBe('Every Mon')
    expect(describeRepeat({ every: 'week', daysOfWeek: [0, 1, 4] })).toBe('Every Mon, Thu and Sun')
    expect(describeRepeat({ every: 'month', dayOfMonth: 22 })).toBe('Every month on the 22nd')
    expect([1, 2, 3, 4, 11, 12, 13, 21, 23, 31].map(formatOrdinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '23rd', '31st'])
  })
})

describe('what shows on the home screen', () => {
  it('shows on its day, and one more day when it isn’t done', () => {
    expect(getTodaysOccurrence(onMondays(), '2026-12-14')).toMatchObject({ occurrenceDate: '2026-12-14', isCarriedOver: false, status: 'todo' })
    expect(getTodaysOccurrence(onMondays(), '2026-12-15')).toMatchObject({ occurrenceDate: '2026-12-14', isCarriedOver: true })
    expect(getTodaysOccurrence(onMondays(), '2026-12-16')).toBeNull() // missed: gone until next Monday
    expect(getTodaysOccurrence(onMondays(), '2026-12-21')).toMatchObject({ occurrenceDate: '2026-12-21' })
  })

  it('done on its day: not shown the next day; finished a day late: shown as done that day', () => {
    const doneMonday = onMondays({ completions: { '2026-12-14': new Date(2026, 11, 14, 17).toISOString() } })
    expect(getTodaysOccurrence(doneMonday, '2026-12-14')).toMatchObject({ status: 'done' })
    expect(getTodaysOccurrence(doneMonday, '2026-12-15')).toBeNull()
    const doneTuesday = onMondays({ completions: { '2026-12-14': new Date(2026, 11, 15, 9).toISOString() } })
    expect(getTodaysOccurrence(doneTuesday, '2026-12-15')).toMatchObject({ occurrenceDate: '2026-12-14', status: 'done' })
  })

  it('a daily task never shows twice: today’s replaces yesterday’s', () => {
    expect(getTodaysOccurrence(daily(), '2026-12-15')).toMatchObject({ occurrenceDate: '2026-12-15', isCarriedOver: false })
    expect(getTasksForToday([daily()], '2026-12-15')).toHaveLength(1)
  })

  it('sits on today’s list next to one-time tasks, with an overdue one-time task kept as before', () => {
    const late = { id: 'late', title: 'Late essay', priority: 1, dueDate: '2026-12-01', status: 'todo', completedAt: null }
    const today = getTasksForToday([onMondays(), late], '2026-12-15')
    expect(today.map((task) => task.id)).toEqual(['late', 'report'])
    expect(getTasksForToday([onMondays(), late], '2026-12-17').map((task) => task.id)).toEqual(['late'])
  })

  it('knows a past occurrence that wasn’t done is missed', () => {
    expect(toOccurrence(onMondays(), '2026-12-14', '2026-12-16')).toMatchObject({ isMissed: true, isCarriedOver: false })
    expect(toOccurrence(onMondays(), '2026-12-14', '2026-12-15')).toMatchObject({ isMissed: false, isCarriedOver: true })
    expect(toOccurrence(onMondays(), '2026-12-21', '2026-12-15')).toMatchObject({ isMissed: false, isCarriedOver: false })
  })
})

describe('next occurrences, the Tasks page and the calendar', () => {
  it('finds the next one that isn’t done', () => {
    const doneEarly = onMondays({ completions: { '2026-12-21': '2026-12-19T10:00:00.000Z' } })
    expect(getNextOpenOccurrenceDate(onMondays(), '2026-12-14')).toBe('2026-12-21')
    expect(getNextOpenOccurrenceDate(doneEarly, '2026-12-14')).toBe('2026-12-28')
  })

  it('Coming up shows only the next one, even for a daily task', () => {
    const upcoming = getUpcomingTasks([daily(), onMondays({ id: 'weekly' })], '2026-12-15', '2026-12-22')
    expect(upcoming.map((task) => `${task.id} ${task.dueDate}`)).toEqual(['report 2026-12-16', 'weekly 2026-12-21'])
  })

  it('the Tasks page lists it once as its current occurrence, plus the ones done', () => {
    const task = onMondays({ completions: { '2026-12-07': '2026-12-07T12:00:00.000Z' }, dueDate: '2026-12-07' })
    const onTuesday = getTaskListItems([task], '2026-12-15')
    expect(onTuesday.map((item) => `${item.occurrenceDate} ${item.status}`)).toEqual(['2026-12-14 todo', '2026-12-07 done'])
    const groups = groupTasksByDue(onTuesday, { todayKey: '2026-12-15', tomorrowKey: '2026-12-16', weekKey: '2026-12-22' })
    expect(groups.map((group) => group.key)).toEqual(['today', 'done']) // carried over: today's, never "Overdue"

    const onWednesday = getTaskListItems([task], '2026-12-16')
    expect(onWednesday[0].occurrenceDate).toBe('2026-12-21') // missed one dropped: next Monday
  })

  it('the calendar shows each occurrence on its own date', () => {
    const task = onMondays({ completions: { '2026-12-14': '2026-12-14T12:00:00.000Z' } })
    expect(getTasksOnDate([task], '2026-12-14', '2026-12-16')[0]).toMatchObject({ dueDate: '2026-12-14', status: 'done' })
    expect(getTasksOnDate([task], '2026-12-21', '2026-12-16')[0]).toMatchObject({ dueDate: '2026-12-21', status: 'todo' })
    expect(getTasksOnDate([task], '2026-12-15', '2026-12-16')).toEqual([])
  })

  it('passes occurrence views through unchanged, so working out twice is safe', () => {
    const once = getTasksOnDate([onMondays()], '2026-12-15', '2026-12-15')
    expect(getTasksOnDate(once, '2026-12-15', '2026-12-15')).toEqual(once)
  })

  it('counts each finished occurrence', () => {
    const task = daily({ completions: { '2026-12-14': '2026-12-14T08:00:00.000Z', '2026-12-15': '2026-12-15T08:00:00.000Z' } })
    expect(getTasksWithDoneOccurrences([task]).map((item) => item.occurrenceDate)).toEqual(['2026-12-14', '2026-12-15'])
  })
})
