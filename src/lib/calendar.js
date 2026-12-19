/**
 * Calendar logic for My Schedule: date ranges, the agenda for a day,
 * free time between commitments and the layout of overlapping blocks.
 */
import { addDays, formatDuration, formatTime, getDayOfWeek, LOCALE, minutesToTime, parseDateKey, timeToMinutes, toDateKey } from './dates.js'
import { buildDayTimeline, getFixedEventsForDate } from './schedule.js'
import { getTasksOnDate } from './repeat.js'
import { isTaskDone } from './tasks.js'
import { FIXED_EVENT_CATEGORIES } from './timetable.js'

export const CALENDAR_VIEWS = Object.freeze([
  { value: 'day', label: 'Day', shortcut: 'D' },
  { value: 'week', label: 'Week', shortcut: 'W' },
  { value: 'month', label: 'Month', shortcut: 'M' },
])

/** Minutes kept clear before and after a commitment. */
export const FREE_TIME_BUFFER = 10
/** Gaps shorter than this are not worth showing as free time. */
export const MIN_FREE_MINUTES = 30

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/

export function isValidDateKey(value) {
  return typeof value === 'string' && DATE_KEY.test(value) && toDateKey(parseDateKey(value)) === value
}

export function isCalendarView(value) {
  return CALENDAR_VIEWS.some((view) => view.value === value)
}

// ------------------------------------------------------------------ ranges

/** The Monday on or before `dateKey`. */
export function getWeekStart(dateKey) {
  return addDays(dateKey, -((getDayOfWeek(dateKey) + 6) % 7))
}

/** Monday to Sunday of the week containing `dateKey`. */
export function getWeekDates(dateKey) {
  const start = getWeekStart(dateKey)
  return Array.from({ length: 7 }, (_, index) => addDays(start, index))
}

/** Same day of the month `months` away, clamped to that month's length (31 Jan + 1 → 28 Feb). */
export function addMonths(dateKey, months) {
  const date = parseDateKey(dateKey)
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(date.getDate(), lastDay))
  return toDateKey(target)
}

/** Whole weeks (Monday first) covering the month of `dateKey`. */
export function getMonthGrid(dateKey) {
  const date = parseDateKey(dateKey)
  const first = toDateKey(new Date(date.getFullYear(), date.getMonth(), 1))
  const last = toDateKey(new Date(date.getFullYear(), date.getMonth() + 1, 0))
  const start = getWeekStart(first)
  const end = addDays(getWeekStart(last), 6)
  const month = first.slice(0, 7)
  const cells = []
  for (let key = start; key <= end; key = addDays(key, 1)) {
    cells.push({ dateKey: key, isCurrentMonth: key.slice(0, 7) === month })
  }
  return cells
}

/** The date one step earlier (-1) or later (+1) in the given view. */
export function shiftDate(dateKey, view, direction) {
  if (view === 'month') return addMonths(dateKey, direction)
  return addDays(dateKey, direction * (view === 'week' ? 7 : 1))
}

const format = (dateKey, options) => parseDateKey(dateKey).toLocaleDateString(LOCALE, options)

/** "Friday, 11 December 2026", "7 – 13 Dec 2026" or "December 2026". */
export function formatRangeLabel(view, dateKey) {
  if (view === 'month') return format(dateKey, { month: 'long', year: 'numeric' })
  if (view === 'day') return format(dateKey, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const [start, end] = [getWeekStart(dateKey), addDays(getWeekStart(dateKey), 6)]
  const sameYear = start.slice(0, 4) === end.slice(0, 4)
  const sameMonth = sameYear && start.slice(5, 7) === end.slice(5, 7)
  const startLabel = format(start, sameMonth ? { day: 'numeric' } : sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })
  return `${startLabel} – ${format(end, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

// ------------------------------------------------------------------ agenda

const byStartTime = (a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? '') || a.title.localeCompare(b.title)

/**
 * Everything on one date:
 * - `timed`: classes, timed events and planned task blocks, in time order
 * - `allDay`: events without a start time
 * - `dueTasks`: tasks due that day without a planned block (on today, also
 *   open overdue tasks), open ones first
 */
export function getDayAgenda({ fixedEvents, events, tasks: allTasks, scheduleBlocks, dateKey, today }) {
  const tasks = getTasksOnDate(allTasks, dateKey, today) // repeating tasks as that day's occurrence
  const timed = buildDayTimeline({ fixedEvents, scheduleBlocks, tasks, events, dateKey })
  const scheduled = new Set(timed.filter((item) => item.kind === 'task').map((item) => item.taskId))
  const isDueHere = (task) =>
    task.dueDate === dateKey || (dateKey === today && task.dueDate && task.dueDate < today && !isTaskDone(task))
  const dueTasks = tasks
    .filter((task) => isDueHere(task) && !scheduled.has(task.id))
    .sort((a, b) => Number(isTaskDone(a)) - Number(isTaskDone(b)) || a.priority - b.priority || a.title.localeCompare(b.title))
  const allDay = events.filter((event) => event.date === dateKey && !event.startTime).sort(byStartTime)
  return { timed, allDay, dueTasks }
}

/** Markers for the week strip and month grid. */
export function getDayMarkers({ fixedEvents, events, tasks, dateKey }) {
  const dayEvents = events.filter((event) => event.date === dateKey).sort(byStartTime)
  return {
    classCount: getFixedEventsForDate(fixedEvents, dateKey).length,
    examCount: dayEvents.filter((event) => event.type === 'exam').length,
    events: dayEvents,
    dueCount: getTasksOnDate(tasks, dateKey, null).filter((task) => task.dueDate === dateKey && !isTaskDone(task)).length,
  }
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`

/** Screen-reader suffix for a day's markers: ", 3 classes, 1 exam, 2 tasks due". */
export function describeMarkers({ classCount, examCount, events, dueCount }) {
  const eventCount = events.length - examCount
  const parts = [
    classCount > 0 && count(classCount, 'class', 'classes'),
    examCount > 0 && count(examCount, 'exam', 'exams'),
    eventCount > 0 && count(eventCount, 'event', 'events'),
    dueCount > 0 && count(dueCount, 'task due', 'tasks due'),
  ].filter(Boolean)
  return parts.length ? `, ${parts.join(', ')}` : ', nothing planned'
}

/** "Friday 11 December" (or with the year: "Friday 11 December 2026"). */
export function formatDayLabel(dateKey, { withYear = false } = {}) {
  return format(dateKey, { weekday: 'long', day: 'numeric', month: 'long', ...(withYear && { year: 'numeric' }) }).replace(',', '')
}

// --------------------------------------------------------------- free time

/**
 * Gaps of at least `minMinutes` between commitments, keeping `buffer`
 * minutes clear around each one, within the user's day. Pass `fromMinutes`
 * (e.g. now) to skip time that has already gone.
 * @returns {Array<{ startTime, endTime, minutes }>}
 */
export function findFreeSlots(
  items,
  { dayStart = '07:00', dayEnd = '23:00', buffer = FREE_TIME_BUFFER, minMinutes = MIN_FREE_MINUTES, fromMinutes = 0 } = {},
) {
  const windowStart = Math.max(timeToMinutes(dayStart), fromMinutes)
  const windowEnd = timeToMinutes(dayEnd)
  const busy = items
    .map((item) => [timeToMinutes(item.startTime) - buffer, timeToMinutes(item.endTime) + buffer])
    .sort((a, b) => a[0] - b[0])

  const slots = []
  const addSlot = (start, end) => {
    if (end - start >= minMinutes) slots.push({ startTime: minutesToTime(start), endTime: minutesToTime(end), minutes: end - start })
  }
  let cursor = windowStart
  for (const [start, end] of busy) {
    if (cursor >= windowEnd) break
    if (start > cursor) addSlot(cursor, Math.min(start, windowEnd))
    cursor = Math.max(cursor, end)
  }
  if (cursor < windowEnd) addSlot(cursor, windowEnd)
  return slots
}

/** Timed items and free slots merged in time order: `{ type: 'item', item }` or `{ type: 'free', slot }`. */
export function mergeWithFreeTime(timed, freeSlots) {
  return [
    ...timed.map((item) => ({ type: 'item', key: item.id, startTime: item.startTime, item })),
    ...freeSlots.map((slot) => ({ type: 'free', key: `free-${slot.startTime}`, startTime: slot.startTime, slot })),
  ].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime))
}

/**
 * Counts for the day summary. `taskCount` is every open task on the day
 * (planned or not); `dueCount` only those due without a planned time.
 */
export function summarizeDay({ timed, allDay, dueTasks }, freeSlots) {
  const events = [...timed.filter((item) => item.kind === 'event'), ...allDay]
  const examCount = events.filter((item) => (item.eventType ?? item.type) === 'exam').length
  const dueCount = dueTasks.filter((task) => !isTaskDone(task)).length
  return {
    classCount: timed.filter((item) => item.kind === 'fixed').length,
    examCount,
    eventCount: events.length - examCount,
    taskCount: dueCount + timed.filter((item) => item.kind === 'task' && !item.isCompleted).length,
    dueCount,
    focusMinutes: timed
      .filter((item) => item.kind === 'task')
      .reduce((total, item) => total + timeToMinutes(item.endTime) - timeToMinutes(item.startTime), 0),
    freeMinutes: freeSlots.reduce((total, slot) => total + slot.minutes, 0),
  }
}

/** "Class", "Exam", "Event" or "Planned task" for a timeline item. */
export function getItemKindLabel(item) {
  if (item.kind === 'task') return 'Planned task'
  if (item.kind === 'event') return item.eventType === 'exam' ? 'Exam' : 'Event'
  return FIXED_EVENT_CATEGORIES.find((category) => category.value === item.category)?.label ?? 'Commitment'
}

/** Accessible name for a timeline item: "Corporate Strategy, 9:00 am to 10:30 am, Class". */
export function describeTimelineItem(item) {
  const done = item.kind === 'task' && item.isCompleted ? ', done' : ''
  return `${item.title}, ${formatTime(item.startTime)} to ${formatTime(item.endTime)}, ${getItemKindLabel(item)}${done}`
}

/** One line for a day: "3 classes · 1 exam · 4 tasks · 3h 50m free". */
export function formatDaySummary({ classCount, examCount, eventCount, taskCount, freeMinutes }) {
  const parts = [
    classCount > 0 && count(classCount, 'class', 'classes'),
    examCount > 0 && count(examCount, 'exam', 'exams'),
    eventCount > 0 && count(eventCount, 'event', 'events'),
    taskCount > 0 && count(taskCount, 'task', 'tasks'),
    freeMinutes > 0 && `${formatDuration(freeMinutes)} free`,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Nothing planned'
}

// ------------------------------------------------------------------ layout

/**
 * Side-by-side lanes for overlapping blocks in a time grid.
 * @returns items with `lane` (0-based) and `lanes` (lanes in its overlap group)
 */
export function layoutLanes(items) {
  const sorted = [...items].sort(
    (a, b) =>
      timeToMinutes(a.startTime) - timeToMinutes(b.startTime) ||
      timeToMinutes(b.endTime) - timeToMinutes(a.endTime),
  )
  const result = []
  let group = []
  let laneEnds = []
  let groupEnd = -1
  const closeGroup = () => {
    for (const entry of group) entry.lanes = laneEnds.length
    result.push(...group)
    group = []
    laneEnds = []
  }
  for (const item of sorted) {
    const start = timeToMinutes(item.startTime)
    const end = timeToMinutes(item.endTime)
    if (group.length && start >= groupEnd) closeGroup()
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start)
    if (lane === -1) lane = laneEnds.push(end) - 1
    else laneEnds[lane] = end
    group.push({ ...item, lane })
    groupEnd = Math.max(groupEnd, end)
  }
  if (group.length) closeGroup()
  return result
}

/** Hour labels for a time grid: "9 am", "12 pm". */
export function formatHourLabel(hour) {
  return new Date(2000, 0, 1, hour).toLocaleTimeString(LOCALE, { hour: 'numeric' })
}

/** Whole hours covering the user's day and every item. */
export function getHourRange(items, { dayStart = '07:00', dayEnd = '23:00' } = {}) {
  const starts = [timeToMinutes(dayStart), ...items.map((item) => timeToMinutes(item.startTime))]
  const ends = [timeToMinutes(dayEnd), ...items.map((item) => timeToMinutes(item.endTime))]
  return {
    startHour: Math.floor(Math.min(...starts) / 60),
    endHour: Math.min(24, Math.ceil(Math.max(...ends) / 60)),
  }
}

/** The next exam on or after today, or null. */
export function getNextExam(events, today) {
  return events.filter((event) => event.type === 'exam' && event.date >= today).sort((a, b) => a.date.localeCompare(b.date) || byStartTime(a, b))[0] ?? null
}
