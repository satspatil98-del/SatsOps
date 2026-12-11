import { addDays, isWeekend } from './dates.js'

/** Does a habit with this frequency expect a check-in on `dateKey`? */
export function isScheduledOn(frequency, dateKey) {
  if (frequency === 'weekdays') return !isWeekend(dateKey)
  return true // 'daily'
}

/** Step back to the previous date the habit is scheduled on. */
function previousScheduledDay(frequency, dateKey) {
  let candidate = addDays(dateKey, -1)
  while (!isScheduledOn(frequency, candidate)) candidate = addDays(candidate, -1)
  return candidate
}

/**
 * Current streak, in scheduled days.
 * A streak stays alive through today even if today isn't checked in yet:
 * it only breaks once a scheduled day passes without a check-in.
 */
export function getCurrentStreak(log, todayKey, frequency = 'daily') {
  const checkIns = new Set(log)
  let cursor = todayKey

  if (!isScheduledOn(frequency, cursor) || !checkIns.has(cursor)) {
    cursor = previousScheduledDay(frequency, cursor)
  }

  let streak = 0
  while (checkIns.has(cursor)) {
    streak += 1
    cursor = previousScheduledDay(frequency, cursor)
  }
  return streak
}

/** Longest run of consecutive scheduled check-ins in the log. */
export function getLongestStreak(log, frequency = 'daily') {
  const sorted = [...new Set(log)].filter((key) => isScheduledOn(frequency, key)).sort()
  let longest = 0
  let current = 0
  let previous = null

  for (const dateKey of sorted) {
    current = previous && previousScheduledDay(frequency, dateKey) === previous ? current + 1 : 1
    longest = Math.max(longest, current)
    previous = dateKey
  }
  return longest
}
