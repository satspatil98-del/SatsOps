import { findFreeSlots } from './calendar.js'
import { addDays, lastNDays, timeToMinutes, toDateKey } from './dates.js'
import { xpByDay } from './gamification.js'
import { getCurrentStreak, isScheduledOn } from './streaks.js'
import { getTasksOnDate, getTasksWithDoneOccurrences } from './repeat.js'
import { getTasksForToday, isTaskDone } from './tasks.js'
import { getTimelineStatus } from './schedule.js'

/** How many of the day's coming items the dashboard shows before "Show more". */
export const DAY_PLAN_PREVIEW = 4

const completedOn = (task) => (task.completedAt ? toDateKey(new Date(task.completedAt)) : null)

/**
 * Today's list for the dashboard, in three parts that never reshuffle when a
 * task is ticked (only the clock moves items between them):
 *  - `earlier`: classes and events that have ended
 *  - `ahead`: anything in progress or still to come, in time order, including
 *    planned task blocks; the first one not yet done is flagged `isNext`
 *    (unless something is on now)
 *  - `anytime`: today's tasks with no time still ahead: due today, overdue,
 *    done today, or planned earlier and still open. Open tasks first (overdue,
 *    then by priority), then the ones done today in the order they were done.
 * @returns {{ earlier: Array<{ item, status }>, ahead: Array<{ item, task?, status, isNext }>, anytime: Array<task> }}
 */
export function buildDayPlan({ timeline, tasks: allTasks, today, nowMinutes }) {
  const tasks = getTasksOnDate(allTasks, today, today) // repeating tasks as today's occurrence
  const tasksById = new Map(tasks.map((task) => [task.id, task]))
  const earlier = []
  const ahead = []
  const taskIdsAhead = new Set()
  const taskIdsPlannedEarlier = new Set()

  for (const item of timeline) {
    const status = getTimelineStatus(item, nowMinutes)
    if (item.kind === 'task') {
      const task = tasksById.get(item.taskId)
      if (!task) continue
      if (status === 'past') taskIdsPlannedEarlier.add(task.id)
      else {
        taskIdsAhead.add(task.id)
        ahead.push({ item, task, status })
      }
    } else if (status === 'past') {
      earlier.push({ item, status })
    } else {
      ahead.push({ item, status })
    }
  }

  // A planned task that's already done is neither "Now" nor "Next".
  const isOpen = (entry) => !entry.task || !isTaskDone(entry.task)
  const nextIndex = ahead.findIndex((entry) => entry.status === 'upcoming' && isOpen(entry))
  const hasCurrent = ahead.some((entry) => entry.status === 'current' && isOpen(entry))
  const aheadWithNext = ahead.map((entry, index) => ({ ...entry, isNext: !hasCurrent && index === nextIndex }))

  const candidates = new Map(getTasksForToday(tasks, today).map((task) => [task.id, task]))
  for (const id of taskIdsPlannedEarlier) {
    const task = tasksById.get(id)
    // A block that has passed keeps its task on today's list until it's done (or was done today).
    if (task && (!isTaskDone(task) || completedOn(task) === today)) candidates.set(id, task)
  }
  const anytime = [...candidates.values()].filter((task) => !taskIdsAhead.has(task.id)).sort(compareAnytime(today))

  return { earlier, ahead: aheadWithNext, anytime }
}

function compareAnytime(today) {
  const isLate = (task) => Boolean(task.dueDate) && task.dueDate < today
  return (a, b) => {
    const aDone = isTaskDone(a)
    const bDone = isTaskDone(b)
    if (aDone !== bDone) return aDone ? 1 : -1
    if (aDone) return (a.completedAt ?? '').localeCompare(b.completedAt ?? '') || a.title.localeCompare(b.title)
    return Number(isLate(b)) - Number(isLate(a)) || a.priority - b.priority || a.title.localeCompare(b.title)
  }
}

/** Minutes until an item starts, for a "Next · in 25m" label. */
export function minutesUntil(item, nowMinutes) {
  return Math.max(0, timeToMinutes(item.startTime) - nowMinutes)
}

/**
 * Today's progress across tasks and habits, for the activity rings.
 * Habits only count on the days they're scheduled.
 */
export function getTodayProgress({ tasks, habits, today }) {
  const todayTasks = getTasksForToday(tasks, today)
  const tasksDone = todayTasks.filter(isTaskDone).length
  const dueHabits = habits.filter((habit) => isScheduledOn(habit.frequency, today))
  const habitsDone = dueHabits.filter((habit) => habit.log.includes(today)).length
  const done = tasksDone + habitsDone
  const total = todayTasks.length + dueHabits.length
  return {
    tasksDone,
    tasksTotal: todayTasks.length,
    habitsDone,
    habitsTotal: dueHabits.length,
    done,
    total,
    value: total === 0 ? 0 : done / total,
  }
}

/**
 * What is left of today: classes, events and exams not over yet, and the free
 * time from now to the end of the user's day, around them and planned tasks
 * (the same rule as the calendar's free time).
 * @returns {{ commitmentsLeft: number, freeMinutes: number }}
 */
export function getRestOfDay({ timeline, nowMinutes, dayStart, dayEnd }) {
  return {
    commitmentsLeft: timeline.filter((item) => item.kind !== 'task' && timeToMinutes(item.endTime) > nowMinutes).length,
    freeMinutes: findFreeSlots(timeline, { dayStart, dayEnd, fromMinutes: nowMinutes }).reduce((total, slot) => total + slot.minutes, 0),
  }
}

/**
 * The last seven days at a glance: XP per day (and the change on the seven
 * before), the best day and how many days earned XP, tasks finished, how often
 * due habits were checked in, and the best current streak.
 */
export function getWeekSummary({ xpEvents, tasks, habits, today }) {
  const days = lastNDays(today, 7)
  const xpDays = xpByDay(xpEvents, days)
  const xpTotal = xpDays.reduce((sum, day) => sum + day.xp, 0)
  const previousTotal = xpByDay(xpEvents, lastNDays(addDays(today, -7), 7)).reduce((sum, day) => sum + day.xp, 0)

  const daySet = new Set(days)
  const tasksDone = getTasksWithDoneOccurrences(tasks).filter((task) => isTaskDone(task) && daySet.has(completedOn(task))).length

  let due = 0
  let checkedIn = 0
  for (const habit of habits) {
    const log = new Set(habit.log)
    for (const day of days) {
      if (!isScheduledOn(habit.frequency, day)) continue
      due += 1
      if (log.has(day)) checkedIn += 1
    }
  }

  const bestDay = xpDays.reduce((best, day) => (day.xp > (best?.xp ?? 0) ? day : best), null)

  return {
    xpDays,
    xpTotal,
    bestDay,
    activeDays: xpDays.filter((day) => day.xp > 0).length,
    xpChange: previousTotal === 0 ? null : Math.round(((xpTotal - previousTotal) / previousTotal) * 100),
    tasksDone,
    habitRate: due === 0 ? null : checkedIn / due,
    bestStreak: Math.max(0, ...habits.map((habit) => getCurrentStreak(habit.log, today, habit.frequency))),
  }
}
