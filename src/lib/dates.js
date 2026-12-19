/**
 * Date helpers. Calendar dates are local `YYYY-MM-DD` strings ("date keys"),
 * times of day are `HH:mm` strings, instants are ISO timestamps.
 */

export const LOCALE = 'en-IN'

const pad = (value) => String(value).padStart(2, '0')

/** Local calendar date key for a Date (defaults to now). */
export function toDateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Parse a date key into a local Date at midnight. */
export function parseDateKey(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** Whether `value` is a date key for a real calendar date (not 31 February). */
export function isDateKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && toDateKey(parseDateKey(value)) === value
}

/** Shift a date key by a number of days (negative goes backwards). */
export function addDays(dateKey, days) {
  const date = parseDateKey(dateKey)
  date.setDate(date.getDate() + days)
  return toDateKey(date)
}

/** Whole days from `fromKey` to `toKey` (positive when `toKey` is later). */
export function diffInDays(fromKey, toKey) {
  const MS_PER_DAY = 86_400_000
  const from = parseDateKey(fromKey)
  const to = parseDateKey(toKey)
  // Round to absorb daylight-saving shifts.
  return Math.round((to - from) / MS_PER_DAY)
}

/** 0 = Sunday … 6 = Saturday */
export function getDayOfWeek(dateKey) {
  return parseDateKey(dateKey).getDay()
}

export function isWeekend(dateKey) {
  const day = getDayOfWeek(dateKey)
  return day === 0 || day === 6
}

/** The last `count` date keys ending at (and including) `endKey`, oldest first. */
export function lastNDays(endKey, count) {
  return Array.from({ length: count }, (_, index) => addDays(endKey, index - count + 1))
}

/** 'HH:mm' -> minutes since midnight */
export function timeToMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** minutes since midnight -> 'HH:mm' */
export function minutesToTime(totalMinutes) {
  return `${pad(Math.floor(totalMinutes / 60))}:${pad(totalMinutes % 60)}`
}

/** Minutes since midnight for a Date (defaults to now). */
export function minutesSinceMidnight(date = new Date()) {
  return date.getHours() * 60 + date.getMinutes()
}

/** 'HH:mm' -> '9:30 am' */
export function formatTime(time) {
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** 75 -> '1h 15m', 45 -> '45m', 120 -> '2h' */
export function formatDuration(totalMinutes) {
  if (totalMinutes <= 0) return '0m'
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes}m`
  if (minutes === 0) return `${hours}h`
  return `${hours}h ${minutes}m`
}

/** '2026-12-11' -> 'Friday, 11 December' */
export function formatLongDate(dateKey) {
  return parseDateKey(dateKey).toLocaleDateString(LOCALE, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

/** '2026-12-11' -> '11 Dec 2026' */
export function formatShortDate(dateKey) {
  return parseDateKey(dateKey).toLocaleDateString(LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/** 'December 2026' for the month key '2026-12'. */
export function formatMonth(monthKey) {
  return parseDateKey(`${monthKey}-01`).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' })
}

/** '2026-12-11' -> 'F' (single-letter weekday) */
export function formatWeekdayInitial(dateKey) {
  return parseDateKey(dateKey).toLocaleDateString(LOCALE, { weekday: 'narrow' })
}

/** '2026-12-11' -> 'Fri' */
export function formatWeekdayShort(dateKey) {
  return parseDateKey(dateKey).toLocaleDateString(LOCALE, { weekday: 'short' })
}

/** Human label for a due date relative to today. */
export function formatRelativeDay(dateKey, todayKey) {
  const delta = diffInDays(todayKey, dateKey)
  if (delta === 0) return 'Today'
  if (delta === 1) return 'Tomorrow'
  if (delta === -1) return 'Yesterday'
  if (delta < 0) return `${Math.abs(delta)} days ago`
  if (delta < 7) return formatWeekdayShort(dateKey)
  return formatShortDate(dateKey)
}

/** 'morning' | 'afternoon' | 'evening' */
export function getDayPeriod(date = new Date()) {
  const hour = date.getHours()
  if (hour < 12) return 'morning'
  if (hour < 17) return 'afternoon'
  return 'evening'
}
