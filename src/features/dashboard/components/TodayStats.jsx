import { CircleCheck, Flame, Timer } from 'lucide-react'
import { ProgressRing } from '../../../components/ui/ProgressRing.jsx'
import { StatTile } from '../../../components/ui/StatTile.jsx'
import { cn } from '../../../lib/cn.js'
import { formatDuration } from '../../../lib/dates.js'
import { getCurrentStreak } from '../../../lib/streaks.js'
import { useHabits } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

export function TodayStats({ className }) {
  const habits = useHabits()
  const { taskStats, habitsDoneToday, today } = useDashboardData()
  const bestStreak = Math.max(0, ...habits.map((habit) => getCurrentStreak(habit.log, today, habit.frequency)))
  const openTasks = taskStats.remaining

  return (
    <div className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4', className)}>
      <StatTile
        icon={CircleCheck}
        tone="brand"
        label="Tasks done"
        value={`${taskStats.completed} / ${taskStats.total}`}
        detail={openTasks === 0 ? 'All clear for today' : `${openTasks} still open`}
        visual={<ProgressRing value={taskStats.progress} tone="brand" />}
      />
      <StatTile
        icon={Flame}
        tone="success"
        label="Habits today"
        value={`${habitsDoneToday} / ${habits.length}`}
        detail={`Best streak: ${bestStreak} ${bestStreak === 1 ? 'day' : 'days'}`}
        visual={<ProgressRing value={habits.length ? habitsDoneToday / habits.length : 0} tone="success" />}
      />
      <StatTile
        icon={Timer}
        tone="sky"
        className="col-span-2 sm:col-span-1"
        label="Focus time left"
        value={formatDuration(taskStats.remainingMinutes)}
        detail={`Across ${openTasks} open ${openTasks === 1 ? 'task' : 'tasks'}`}
      />
    </div>
  )
}
