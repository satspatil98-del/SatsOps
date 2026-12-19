import { getDayOfWeek, minutesToTime, timeToMinutes } from './dates.js'
import { getTasksOnDate } from './repeat.js'
import { isTaskDone } from './tasks.js'
import { isFixedEventActiveOn } from './timetable.js'

/** Fixed (recurring weekly) events that occur on a given date: the right weekday, from their first day to their last. */
export function getFixedEventsForDate(fixedEvents, dateKey) {
  const dayOfWeek = getDayOfWeek(dateKey)
  return fixedEvents.filter((event) => event.daysOfWeek.includes(dayOfWeek) && isFixedEventActiveOn(event, dateKey))
}

/**
 * Merge fixed events, one-off timed events (e.g. exams) and planned task blocks
 * into one ordered timeline. All-day events (no start time) are left out.
 * @returns {Array<{ id, kind: 'fixed' | 'event' | 'task', refId?, taskId?, title, startTime, endTime, location?, category?, eventType?, priority?, isCompleted? }>}
 */
export function buildDayTimeline({ fixedEvents, scheduleBlocks, tasks, events = [], dateKey }) {
  const fixedItems = getFixedEventsForDate(fixedEvents, dateKey).map((event) => ({
    id: `fixed-${event.id}`,
    kind: 'fixed',
    refId: event.id,
    title: event.title,
    startTime: event.startTime,
    endTime: event.endTime,
    location: event.location,
    category: event.category,
  }))

  const tasksById = new Map(getTasksOnDate(tasks, dateKey, null).map((task) => [task.id, task]))
  const taskItems = scheduleBlocks
    .filter((block) => block.date === dateKey && block.kind === 'task' && tasksById.has(block.refId))
    .map((block) => {
      const task = tasksById.get(block.refId)
      return {
        id: `block-${block.id}`,
        kind: 'task',
        taskId: task.id,
        occurrenceDate: task.occurrenceDate ?? null,
        title: task.title,
        startTime: block.startTime,
        endTime: block.endTime,
        category: task.category,
        priority: task.priority,
        isCompleted: isTaskDone(task),
      }
    })

  const eventItems = events
    .filter((event) => event.date === dateKey && event.startTime)
    .map((event) => ({
      id: `event-${event.id}`,
      kind: 'event',
      refId: event.id,
      eventType: event.type,
      title: event.title,
      startTime: event.startTime,
      // A start time with no end is shown as a one-hour block.
      endTime: event.endTime ?? minutesToTime(Math.min(timeToMinutes(event.startTime) + 60, 23 * 60 + 59)),
      location: event.location,
    }))

  return [...fixedItems, ...eventItems, ...taskItems].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
  )
}

/** 'past' | 'current' | 'upcoming' relative to the current minute of the day. */
export function getTimelineStatus(item, nowMinutes) {
  if (nowMinutes >= timeToMinutes(item.endTime)) return 'past'
  if (nowMinutes >= timeToMinutes(item.startTime)) return 'current'
  return 'upcoming'
}

/** Total scheduled minutes for a list of timeline items. */
export function getScheduledMinutes(items) {
  return items.reduce(
    (total, item) => total + timeToMinutes(item.endTime) - timeToMinutes(item.startTime),
    0,
  )
}
