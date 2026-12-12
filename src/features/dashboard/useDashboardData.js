import { useMemo } from 'react'
import { useNow } from '../../hooks/useNow.js'
import { getTodayProgress } from '../../lib/dashboard.js'
import { minutesSinceMidnight, toDateKey } from '../../lib/dates.js'
import { buildDayTimeline } from '../../lib/schedule.js'
import { getTaskStats, getTasksForToday } from '../../lib/tasks.js'
import { useEvents, useFixedEvents, useHabits, useScheduleBlocks, useTasks } from '../../state/hooks.js'

/** Derived "today" data shared by several dashboard widgets. */
export function useDashboardData() {
  const now = useNow()
  const today = toDateKey(now)
  const tasks = useTasks()
  const habits = useHabits()
  const fixedEvents = useFixedEvents()
  const events = useEvents()
  const scheduleBlocks = useScheduleBlocks()

  return useMemo(() => {
    const todayTasks = getTasksForToday(tasks, today)
    const timeline = buildDayTimeline({ fixedEvents, scheduleBlocks, tasks, events, dateKey: today })
    return {
      now,
      today,
      nowMinutes: minutesSinceMidnight(now),
      todayTasks,
      taskStats: getTaskStats(todayTasks),
      timeline,
      progress: getTodayProgress({ tasks, habits, today }),
    }
  }, [now, today, tasks, habits, fixedEvents, events, scheduleBlocks])
}
