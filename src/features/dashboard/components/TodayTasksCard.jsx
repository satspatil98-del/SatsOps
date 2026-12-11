import { useState } from 'react'
import { CalendarDays, CheckCheck, GraduationCap, ListChecks } from 'lucide-react'
import { PriorityFlag } from '../../../components/tasks/PriorityFlag.jsx'
import { TaskDialog } from '../../../components/tasks/TaskDialog.jsx'
import { TaskRow } from '../../../components/tasks/TaskRow.jsx'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { CardLink } from '../../../components/ui/CardLink.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { cn } from '../../../lib/cn.js'
import { addDays, formatRelativeDay } from '../../../lib/dates.js'
import { getUpcomingTasks } from '../../../lib/tasks.js'
import { splitEventsByDate } from '../../../lib/timetable.js'
import { useAppActions, useEvents, useTasks } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

const UPCOMING_LIMIT = 4

/**
 * Next week's one-off events and tasks, soonest first. Events claim slots
 * before tasks, so an exam is never hidden behind smaller to-dos.
 */
function getComingUp(tasks, events, today) {
  const horizon = addDays(today, 7)
  const eventItems = splitEventsByDate(events, today)
    // Today's timed events are on the schedule card; all-day ones only show here.
    .upcoming.filter((event) => event.date <= horizon && (event.date > today || !event.startTime))
    .slice(0, UPCOMING_LIMIT)
    .map((event) => ({ kind: 'event', id: event.id, date: event.date, item: event }))
  const taskItems = getUpcomingTasks(tasks, today, horizon)
    .slice(0, UPCOMING_LIMIT - eventItems.length)
    .map((task) => ({ kind: 'task', id: task.id, date: task.dueDate, item: task }))
  // Stable sort keeps an event ahead of a task due the same day.
  return [...eventItems, ...taskItems].sort((a, b) => a.date.localeCompare(b.date))
}

function ComingUpMarker({ entry }) {
  if (entry.kind === 'task') return <PriorityFlag priority={entry.item.priority} />
  const isExam = entry.item.type === 'exam'
  const Icon = isExam ? GraduationCap : CalendarDays
  return (
    <Icon
      size={14}
      aria-label={isExam ? 'Exam' : 'Event'}
      className={cn('shrink-0', isExam ? 'text-rose-600 dark:text-rose-400' : 'text-brand-600 dark:text-brand-300')}
    />
  )
}

export function TodayTasksCard({ className }) {
  const tasks = useTasks()
  const events = useEvents()
  const { toggleTask } = useAppActions()
  const { todayTasks, taskStats, today } = useDashboardData()
  const [editingTask, setEditingTask] = useState(null)
  const comingUp = getComingUp(tasks, events, today)

  return (
    <Card className={cn('flex flex-col', className)} aria-labelledby="today-tasks-title">
      <CardHeader
        icon={ListChecks}
        title="Today’s tasks"
        titleId="today-tasks-title"
        meta={`${taskStats.completed} of ${taskStats.total} done`}
        action={<CardLink to="/tasks">All tasks</CardLink>}
      />

      {todayTasks.length === 0 ? (
        <EmptyState icon={CheckCheck} title="Nothing due today" description="Tasks due today and anything overdue will appear here." />
      ) : (
        <ul className="px-3 pb-2">
          {todayTasks.map((task) => (
            <TaskRow key={task.id} task={task} today={today} onToggle={toggleTask} onEdit={setEditingTask} />
          ))}
        </ul>
      )}

      {comingUp.length > 0 && (
        <div className="mt-auto border-t border-line px-5 py-3.5">
          <p className="mb-2 text-[11px] font-semibold tracking-[0.08em] text-ink-subtle uppercase">Coming up</p>
          <ul className="space-y-1.5">
            {comingUp.map((entry) => (
              <li key={`${entry.kind}-${entry.id}`} className="flex items-center justify-between gap-3 text-[13px]">
                <span className={cn('flex min-w-0 items-center gap-2', entry.kind === 'event' ? 'font-medium text-ink' : 'text-ink-muted')}>
                  <ComingUpMarker entry={entry} />
                  <span className="truncate">{entry.item.title}</span>
                </span>
                <span className="shrink-0 text-ink-subtle">{formatRelativeDay(entry.date, today)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <TaskDialog isOpen={editingTask !== null} task={editingTask} onClose={() => setEditingTask(null)} />
    </Card>
  )
}
