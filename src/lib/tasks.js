import { toDateKey } from './dates.js'
import { getTasksOnDate, getTasksWithNextOccurrence, validateRepeatInput } from './repeat.js'

/** Task priority levels: 1 = most urgent. */
export const PRIORITIES = Object.freeze({
  1: { label: 'Urgent', short: 'P1' },
  2: { label: 'High', short: 'P2' },
  3: { label: 'Medium', short: 'P3' },
  4: { label: 'Low', short: 'P4' },
})

export const TASK_STATUS = Object.freeze({ TODO: 'todo', DONE: 'done' })

export function isTaskDone(task) {
  return task.status === TASK_STATUS.DONE
}

/** A React key that stays unique when one repeating task appears as several occurrences. */
export const taskKey = (task) => (task.occurrenceDate ? `${task.id}@${task.occurrenceDate}` : task.id)

export function isOverdue(task, todayKey) {
  return !isTaskDone(task) && Boolean(task.dueDate) && task.dueDate < todayKey
}

function completedOn(task) {
  return task.completedAt ? toDateKey(new Date(task.completedAt)) : null
}

/**
 * Tasks that belong on today's list: due today, overdue and still open,
 * or completed today. Open tasks first (overdue, then by priority), then done.
 * A repeating task counts with today's occurrence (or yesterday's, carried over).
 */
export function getTasksForToday(tasks, todayKey) {
  const relevant = getTasksOnDate(tasks, todayKey, todayKey).filter(
    (task) =>
      task.dueDate === todayKey || isOverdue(task, todayKey) || completedOn(task) === todayKey,
  )

  return relevant.sort((a, b) => {
    const doneDiff = Number(isTaskDone(a)) - Number(isTaskDone(b))
    if (doneDiff !== 0) return doneDiff
    if (isTaskDone(a)) return (a.completedAt ?? '').localeCompare(b.completedAt ?? '')
    const overdueDiff = Number(isOverdue(b, todayKey)) - Number(isOverdue(a, todayKey))
    if (overdueDiff !== 0) return overdueDiff
    return a.priority - b.priority
  })
}

/** Summary numbers for a list of today's tasks. */
export function getTaskStats(tasks) {
  const completed = tasks.filter(isTaskDone).length
  const remainingMinutes = tasks
    .filter((task) => !isTaskDone(task))
    .reduce((total, task) => total + (task.estimatedMinutes ?? 0), 0)

  return {
    total: tasks.length,
    completed,
    remaining: tasks.length - completed,
    remainingMinutes,
    progress: tasks.length === 0 ? 0 : completed / tasks.length,
  }
}

/** Open tasks due after today, up to and including `horizonKey`, soonest first. A repeating task shows its next one only. */
export function getUpcomingTasks(tasks, todayKey, horizonKey) {
  return getTasksWithNextOccurrence(tasks, todayKey)
    .filter((task) => !isTaskDone(task) && task.dueDate > todayKey && task.dueDate <= horizonKey)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.priority - b.priority)
}

// ------------------------------------------------------------- Phase 2

export const DEFAULT_CATEGORIES = Object.freeze(['Academics', 'Placements', 'Work', 'Personal', 'Health', 'Admin'])

/** Quick-pick time estimates, in minutes. */
export const ESTIMATE_OPTIONS = Object.freeze([10, 15, 30, 45, 60, 90, 120, 180])

export const TITLE_MAX_LENGTH = 200

/**
 * Validate and normalise task form input.
 * @returns {{ values, errors: Record<string, string>, isValid: boolean }}
 */
export function validateTaskInput(input) {
  const values = {
    title: (input.title ?? '').trim(),
    notes: (input.notes ?? '').trim(),
    priority: Number(input.priority ?? 3),
    dueDate: input.dueDate || null,
    estimatedMinutes: input.estimatedMinutes === '' || input.estimatedMinutes == null ? 0 : Number(input.estimatedMinutes),
    category: (input.category ?? '').trim() || 'Personal',
  }
  const errors = {}
  if (!values.title) errors.title = 'Give the task a title.'
  else if (values.title.length > TITLE_MAX_LENGTH) errors.title = `Keep the title under ${TITLE_MAX_LENGTH} characters.`
  if (![1, 2, 3, 4].includes(values.priority)) errors.priority = 'Choose a priority.'
  if (values.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(values.dueDate)) errors.dueDate = 'Enter a valid date.'
  if (!Number.isFinite(values.estimatedMinutes) || values.estimatedMinutes < 0 || values.estimatedMinutes > 720) {
    errors.estimatedMinutes = 'Enter between 0 and 720 minutes.'
  }
  validateRepeatInput(input, values, errors)
  return { values, errors, isValid: Object.keys(errors).length === 0 }
}

/** Categories in use plus the defaults, alphabetised. */
export function getCategories(tasks) {
  return [...new Set([...DEFAULT_CATEGORIES, ...tasks.map((task) => task.category).filter(Boolean)])].sort()
}

/**
 * Filter tasks for the Tasks page.
 * @param {{ status: 'open' | 'done' | 'all', priority: 'all' | 1-4, category: 'all' | string, query: string }} filters
 */
export function filterTasks(tasks, { status = 'open', priority = 'all', category = 'all', query = '' } = {}) {
  const needle = query.trim().toLowerCase()
  return tasks.filter((task) => {
    if (status === 'open' && isTaskDone(task)) return false
    if (status === 'done' && !isTaskDone(task)) return false
    if (priority !== 'all' && task.priority !== Number(priority)) return false
    if (category !== 'all' && task.category !== category) return false
    if (needle && !`${task.title} ${task.notes ?? ''}`.toLowerCase().includes(needle)) return false
    return true
  })
}

const GROUPS = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'tomorrow', label: 'Tomorrow' },
  { key: 'week', label: 'Next 7 days' },
  { key: 'later', label: 'Later' },
  { key: 'someday', label: 'No due date' },
  { key: 'done', label: 'Completed' },
]

function groupKeyFor(task, todayKey, tomorrowKey, weekKey) {
  if (isTaskDone(task)) return 'done'
  if (!task.dueDate) return 'someday'
  if (task.isCarriedOver) return 'today' // a repeating task's from yesterday: still today's, not overdue
  if (task.dueDate < todayKey) return 'overdue'
  if (task.dueDate === todayKey) return 'today'
  if (task.dueDate === tomorrowKey) return 'tomorrow'
  if (task.dueDate <= weekKey) return 'week'
  return 'later'
}

/**
 * Group tasks into due-date buckets, each sorted sensibly.
 * Pass the keys for tomorrow and the end of the 7-day window to keep this pure.
 * @returns {Array<{ key, label, tasks }>} non-empty groups only
 */
export function groupTasksByDue(tasks, { todayKey, tomorrowKey, weekKey }) {
  const buckets = Object.fromEntries(GROUPS.map((group) => [group.key, []]))
  for (const task of tasks) buckets[groupKeyFor(task, todayKey, tomorrowKey, weekKey)].push(task)

  const byDueThenPriority = (a, b) =>
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.priority - b.priority || a.title.localeCompare(b.title)
  for (const [key, list] of Object.entries(buckets)) {
    list.sort(key === 'done' ? (a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '') : byDueThenPriority)
  }
  return GROUPS.map((group) => ({ ...group, tasks: buckets[group.key] })).filter((group) => group.tasks.length > 0)
}
