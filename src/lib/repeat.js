import { addDays, getDayOfWeek, isDateKey, isWeekend, parseDateKey, toDateKey } from './dates.js'
import { WEEK_DAYS } from './timetable.js'

/**
 * Repeating tasks. A repeating task is ONE stored task with a `repeat` rule,
 * starting on its `dueDate`, and `completions` (date of each finished
 * occurrence → when it was finished). Each day's occurrence is worked out
 * here as a read-only "occurrence view": the task with that date as its
 * `dueDate` and its own done state, so the rest of the app can treat it like
 * any other task. Nothing is copied or generated, so nothing can duplicate
 * between devices.
 *
 * On the home screen an occurrence shows on its day; if it isn't done it stays
 * one more day ("carried over"), unless the next one is already due that day.
 * After that it is missed and drops off until the next one.
 */

/** `repeat.every` values, in the order the form lists them. */
export const REPEAT_OPTIONS = Object.freeze([
  { value: 'none', label: 'Does not repeat' },
  { value: 'day', label: 'Every day' },
  { value: 'weekday', label: 'Every weekday (Mon–Fri)' },
  { value: 'week', label: 'Every week' },
  { value: 'month', label: 'Every month' },
])

const KINDS = new Set(['day', 'weekday', 'week', 'month'])

/** How far ahead to look for the next occurrence (a monthly one is at most 31 days away). */
const SEARCH_DAYS = 400

export const isRepeating = (task) => Boolean(task?.repeat && KINDS.has(task.repeat.every))

/** A stored repeating task, as opposed to one of its occurrence views (which pass through unchanged). */
const isSeries = (task) => isRepeating(task) && !task.occurrenceDate

/** The id XP entries use for one occurrence, so each is earned and reversed on its own. */
export const occurrenceXpId = (taskId, dateKey) => `${taskId}@${dateKey}`

/** 1 → "1st", 22 → "22nd", 13 → "13th". */
export function formatOrdinal(n) {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`
}

/** "Every day", "Every weekday", "Every Mon and Thu", "Every month on the 5th". */
export function describeRepeat(repeat) {
  if (!repeat) return ''
  if (repeat.every === 'day') return 'Every day'
  if (repeat.every === 'weekday') return 'Every weekday'
  if (repeat.every === 'month') return `Every month on the ${formatOrdinal(repeat.dayOfMonth)}`
  const days = WEEK_DAYS.filter((day) => repeat.daysOfWeek?.includes(day.value)).map((day) => day.short)
  if (days.length === 7) return 'Every day'
  if (days.length <= 1) return `Every ${days[0] ?? 'week'}`
  return `Every ${days.slice(0, -1).join(', ')} and ${days.at(-1)}`
}

const daysInMonth = (date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()

/** Whether the rule falls on `dateKey` (ignoring the first day). The 29th–31st fall on the last day of shorter months. */
function ruleMatches(repeat, dateKey) {
  switch (repeat.every) {
    case 'day':
      return true
    case 'weekday':
      return !isWeekend(dateKey)
    case 'week':
      return (repeat.daysOfWeek ?? []).includes(getDayOfWeek(dateKey))
    case 'month': {
      const date = parseDateKey(dateKey)
      return date.getDate() === Math.min(repeat.dayOfMonth, daysInMonth(date))
    }
    default:
      return false
  }
}

/** Whether a repeating task has an occurrence on `dateKey`: on or after its first day, on a day its rule falls. */
export function occursOn(task, dateKey) {
  return isRepeating(task) && isDateKey(task.dueDate) && dateKey >= task.dueDate && ruleMatches(task.repeat, dateKey)
}

/** The first occurrence after `afterKey` that isn't done yet, or null. */
export function getNextOpenOccurrenceDate(task, afterKey) {
  for (let offset = 1; offset <= SEARCH_DAYS; offset += 1) {
    const dateKey = addDays(afterKey, offset)
    if (occursOn(task, dateKey) && !task.completions?.[dateKey]) return dateKey
  }
  return null
}

/**
 * One occurrence of a repeating task as a task-like view: `dueDate` and
 * `occurrenceDate` are its date, `startDate` the task's first day, and its
 * done state comes from `completions`. Relative to `today`:
 * `isCarriedOver` (yesterday's, still open, still on today's list) or
 * `isMissed` (past and not done).
 */
export function toOccurrence(task, dateKey, today) {
  const completedAt = task.completions?.[dateKey] ?? null
  const isCarriedOver = !completedAt && Boolean(today) && dateKey === addDays(today, -1) && !occursOn(task, today)
  return {
    ...task,
    startDate: task.dueDate,
    dueDate: dateKey,
    occurrenceDate: dateKey,
    status: completedAt ? 'done' : 'todo',
    completedAt,
    isCarriedOver,
    isMissed: !completedAt && Boolean(today) && dateKey < today && !isCarriedOver,
  }
}

/**
 * The occurrence that belongs on today's list, or null: today's; otherwise
 * yesterday's while it is open (carried over), or when it was finished today.
 */
export function getTodaysOccurrence(task, today) {
  if (occursOn(task, today)) return toOccurrence(task, today, today)
  const yesterday = addDays(today, -1)
  if (!occursOn(task, yesterday)) return null
  const occurrence = toOccurrence(task, yesterday, today)
  if (!occurrence.completedAt) return occurrence
  return toDateKey(new Date(occurrence.completedAt)) === today ? occurrence : null
}

/** One-time tasks unchanged, and every finished occurrence of each repeating task, as done views. */
export function getTasksWithDoneOccurrences(tasks) {
  return tasks.flatMap((task) => (isSeries(task) ? getDoneOccurrences(task) : [task]))
}

/** Every finished occurrence of a repeating task, as done views. */
export function getDoneOccurrences(task) {
  return Object.keys(task.completions ?? {})
    .filter(isDateKey)
    .map((dateKey) => toOccurrence(task, dateKey))
}

/**
 * Tasks as they stand on `dateKey`: one-time tasks unchanged, and each
 * repeating task's occurrence on that date. On today, a carried-over
 * occurrence from yesterday (or one finished today) is included too.
 */
export function getTasksOnDate(tasks, dateKey, today) {
  const result = []
  for (const task of tasks) {
    if (!isSeries(task)) result.push(task)
    else if (dateKey === today) {
      const occurrence = getTodaysOccurrence(task, today)
      if (occurrence) result.push(occurrence)
    } else if (occursOn(task, dateKey)) result.push(toOccurrence(task, dateKey, today))
  }
  return result
}

/** One-time tasks unchanged, and each repeating task's next open occurrence after today (for "Coming up"). */
export function getTasksWithNextOccurrence(tasks, today) {
  return tasks.flatMap((task) => {
    if (!isSeries(task)) return [task]
    const next = getNextOpenOccurrenceDate(task, today)
    return next ? [toOccurrence(task, next, today)] : []
  })
}

/**
 * The Tasks page list: one-time tasks unchanged; each repeating task once as
 * its current occurrence (today's or a carried-over one while open, otherwise
 * the next one), plus every occurrence already finished.
 */
export function getTaskListItems(tasks, today) {
  return tasks.flatMap((task) => {
    if (!isSeries(task)) return [task]
    const todays = getTodaysOccurrence(task, today)
    const currentDate = todays && !todays.completedAt ? todays.occurrenceDate : getNextOpenOccurrenceDate(task, today)
    const current = currentDate ? [toOccurrence(task, currentDate, today)] : []
    return [...current, ...getDoneOccurrences(task)]
  })
}

/**
 * Check the repeat part of the task form. `input.repeat` is a REPEAT_OPTIONS
 * value and `input.repeatDays` the weekdays for 'week'; a monthly task repeats
 * on its first day's date. Adds `repeat` (or null) to `values`.
 */
export function validateRepeatInput(input, values, errors) {
  const every = input.repeat ?? 'none'
  if (every === 'none' || !KINDS.has(every)) {
    values.repeat = null
    return
  }
  if (!values.dueDate) errors.dueDate = 'Choose the first day it’s due.'
  if (every === 'week') {
    const daysOfWeek = [...new Set((input.repeatDays ?? []).map(Number))].filter((day) => day >= 0 && day <= 6).sort()
    if (daysOfWeek.length === 0) errors.repeatDays = 'Pick at least one day.'
    values.repeat = { every, daysOfWeek }
  } else if (every === 'month') {
    values.repeat = { every, dayOfMonth: isDateKey(values.dueDate) ? parseDateKey(values.dueDate).getDate() : 1 }
  } else {
    values.repeat = { every }
  }
}
