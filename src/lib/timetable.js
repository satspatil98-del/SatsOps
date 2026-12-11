import { diffInDays, timeToMinutes } from './dates.js'

/** Week starting Monday, as used in Indian academic and office timetables. 0 = Sunday. */
export const WEEK_DAYS = Object.freeze([
  { value: 1, short: 'Mon', initial: 'M', label: 'Monday' },
  { value: 2, short: 'Tue', initial: 'T', label: 'Tuesday' },
  { value: 3, short: 'Wed', initial: 'W', label: 'Wednesday' },
  { value: 4, short: 'Thu', initial: 'T', label: 'Thursday' },
  { value: 5, short: 'Fri', initial: 'F', label: 'Friday' },
  { value: 6, short: 'Sat', initial: 'S', label: 'Saturday' },
  { value: 0, short: 'Sun', initial: 'S', label: 'Sunday' },
])

export const FIXED_EVENT_CATEGORIES = Object.freeze([
  { value: 'class', label: 'Class' },
  { value: 'lab', label: 'Lab' },
  { value: 'session', label: 'Session' },
  { value: 'work', label: 'Work' },
  { value: 'sport', label: 'Sport' },
  { value: 'review', label: 'Review' },
  { value: 'other', label: 'Other' },
])

export const EVENT_TYPES = Object.freeze([
  { value: 'exam', label: 'Exam' },
  { value: 'event', label: 'Event' },
])

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

function validateTimes(values, errors, { required }) {
  if (required && !values.startTime) errors.startTime = 'Add a start time.'
  if (required && !values.endTime) errors.endTime = 'Add an end time.'
  if (values.startTime && !TIME_PATTERN.test(values.startTime)) errors.startTime = 'Use a valid time.'
  if (values.endTime && !TIME_PATTERN.test(values.endTime)) errors.endTime = 'Use a valid time.'
  if (values.endTime && !values.startTime) errors.startTime = 'Add a start time too.'
  if (
    values.startTime &&
    values.endTime &&
    !errors.startTime &&
    !errors.endTime &&
    timeToMinutes(values.endTime) <= timeToMinutes(values.startTime)
  ) {
    errors.endTime = 'End time must be after the start time.'
  }
}

/** Validate a recurring weekly commitment (class, shift, practice). */
export function validateFixedEventInput(input) {
  const values = {
    title: (input.title ?? '').trim(),
    category: input.category || 'class',
    daysOfWeek: [...new Set((input.daysOfWeek ?? []).map(Number))].sort(),
    startTime: input.startTime || '',
    endTime: input.endTime || '',
    location: (input.location ?? '').trim(),
  }
  const errors = {}
  if (!values.title) errors.title = 'Give it a name.'
  if (values.daysOfWeek.length === 0) errors.daysOfWeek = 'Pick at least one day.'
  validateTimes(values, errors, { required: true })
  return { values, errors, isValid: Object.keys(errors).length === 0 }
}

/** Validate a one-off dated event such as an exam. Times are optional (all-day). */
export function validateEventInput(input) {
  const values = {
    title: (input.title ?? '').trim(),
    type: input.type === 'exam' ? 'exam' : 'event',
    date: input.date || '',
    startTime: input.startTime || null,
    endTime: input.endTime || null,
    location: (input.location ?? '').trim(),
    notes: (input.notes ?? '').trim(),
  }
  const errors = {}
  if (!values.title) errors.title = 'Give it a name.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date)) errors.date = 'Choose a date.'
  validateTimes(values, errors, { required: false })
  return { values, errors, isValid: Object.keys(errors).length === 0 }
}

/** Fixed events for each weekday, Monday first, each sorted by start time. */
export function groupFixedEventsByDay(fixedEvents) {
  return WEEK_DAYS.map((day) => ({
    ...day,
    events: fixedEvents
      .filter((event) => event.daysOfWeek.includes(day.value))
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)),
  }))
}

/** One-off events split into upcoming (soonest first) and past (most recent first). */
export function splitEventsByDate(events, todayKey) {
  const upcoming = events.filter((event) => event.date >= todayKey).sort(compareEvents)
  const past = events.filter((event) => event.date < todayKey).sort((a, b) => compareEvents(b, a))
  return { upcoming, past }
}

function compareEvents(a, b) {
  return a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? '')
}

/** "Today", "Tomorrow", "in 7 days", "3 days ago" */
export function formatCountdown(dateKey, todayKey) {
  const days = diffInDays(todayKey, dateKey)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  return days > 0 ? `in ${days} days` : `${Math.abs(days)} days ago`
}
