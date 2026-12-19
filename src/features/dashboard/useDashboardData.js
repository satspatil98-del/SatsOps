import { useMemo } from 'react'
import { isFeatureAvailable } from '../../config/navigation.js'
import { useNow } from '../../hooks/useNow.js'
import { getRestOfDay, getTodayProgress } from '../../lib/dashboard.js'
import { minutesSinceMidnight, toDateKey } from '../../lib/dates.js'
import { buildDayTimeline } from '../../lib/schedule.js'
import { getTaskStats, getTasksForToday } from '../../lib/tasks.js'
import { useEvents, useFixedEvents, useHabits, useProfile, useScheduleBlocks, useTasks } from '../../state/hooks.js'

/**
 * Derived "today" data shared by several dashboard widgets. Habits count
 * towards today's progress only once the Habit Tracker is built.
 */
export function useDashboardData() {
  const now = useNow()
  const today = toDateKey(now)
  const tasks = useTasks()
  const habits = useHabits()
  const fixedEvents = useFixedEvents()
  const events = useEvents()
  const scheduleBlocks = useScheduleBlocks()
  const { dayStart, dayEnd } = useProfile()

  return useMemo(() => {
    const todayTasks = getTasksForToday(tasks, today)
    const timeline = buildDayTimeline({ fixedEvents, scheduleBlocks, tasks, events, dateKey: today })
    const nowMinutes = minutesSinceMidnight(now)
    const showsHabits = isFeatureAvailable('habits')
    return {
      now,
      today,
      nowMinutes,
      todayTasks,
      taskStats: getTaskStats(todayTasks),
      timeline,
      showsHabits,
      progress: getTodayProgress({ tasks, habits: showsHabits ? habits : [], today }),
      restOfDay: getRestOfDay({ timeline, nowMinutes, dayStart, dayEnd }),
    }
  }, [now, today, tasks, habits, fixedEvents, events, scheduleBlocks, dayStart, dayEnd])
}
