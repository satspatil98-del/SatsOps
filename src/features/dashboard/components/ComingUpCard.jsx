import { CalendarClock, CalendarDays, CalendarRange, GraduationCap } from 'lucide-react'
import { PriorityFlag } from '../../../components/tasks/PriorityFlag.jsx'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { CardLink } from '../../../components/ui/CardLink.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { cn } from '../../../lib/cn.js'
import { addDays, diffInDays, formatRelativeDay, formatTime } from '../../../lib/dates.js'
import { getUpcomingTasks } from '../../../lib/tasks.js'
import { splitEventsByDate } from '../../../lib/timetable.js'
import { useEvents, useTasks } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

const LIMIT = 4

/**
 * Next week's exams, events and task deadlines, soonest first. Events claim
 * slots before tasks, so an exam is never hidden behind smaller to-dos.
 */
function getComingUp(tasks, events, today) {
  const horizon = addDays(today, 7)
  const eventItems = splitEventsByDate(events, today)
    // Today's timed events are already in Your day; all-day ones only show here.
    .upcoming.filter((event) => event.date <= horizon && (event.date > today || !event.startTime))
    .slice(0, LIMIT)
    .map((event) => ({ kind: 'event', id: event.id, date: event.date, item: event }))
  const taskItems = getUpcomingTasks(tasks, today, horizon)
    .slice(0, LIMIT - eventItems.length)
    .map((task) => ({ kind: 'task', id: task.id, date: task.dueDate, item: task }))
  // Stable sort keeps an event ahead of a task due the same day.
  return [...eventItems, ...taskItems].sort((a, b) => a.date.localeCompare(b.date))
}

function Marker({ entry }) {
  if (entry.kind === 'task') {
    return (
      <span className="grid h-8 w-9 shrink-0 place-items-center rounded-lg bg-surface-muted">
        <PriorityFlag priority={entry.item.priority} />
      </span>
    )
  }
  const isExam = entry.item.type === 'exam'
  const Icon = isExam ? GraduationCap : CalendarDays
  return (
    <span
      className={cn(
        'grid h-8 w-9 shrink-0 place-items-center rounded-lg',
        isExam ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300' : 'bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-500/10 dark:text-fuchsia-300',
      )}
    >
      <Icon size={15} aria-label={isExam ? 'Exam' : 'Event'} />
    </span>
  )
}

function describe(entry) {
  if (entry.kind === 'task') return `Due · ${entry.item.category}`
  const label = entry.item.type === 'exam' ? 'Exam' : 'Event'
  return entry.item.startTime ? `${label} · ${formatTime(entry.item.startTime)}` : label
}

export function ComingUpCard({ className }) {
  const tasks = useTasks()
  const events = useEvents()
  const { today } = useDashboardData()
  const comingUp = getComingUp(tasks, events, today)

  return (
    <Card className={cn('flex flex-col', className)} aria-labelledby="coming-up-title">
      <CardHeader
        icon={CalendarClock}
        title="Coming up"
        titleId="coming-up-title"
        meta="Next 7 days"
        action={<CardLink to="/schedule?view=week">Calendar</CardLink>}
      />
      {comingUp.length === 0 ? (
        <EmptyState icon={CalendarRange} title="A quiet week ahead" description="Exams, events and deadlines in the next 7 days appear here." className="pt-2 pb-8" />
      ) : (
        <ul className="space-y-1 px-3 pb-3">
          {comingUp.map((entry) => {
            const days = diffInDays(today, entry.date)
            const isExam = entry.kind === 'event' && entry.item.type === 'exam'
            return (
              <li key={`${entry.kind}-${entry.id}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5">
                <Marker entry={entry} />
                <div className="min-w-0 flex-1">
                  <p className={cn('truncate text-[13px] leading-5', entry.kind === 'event' ? 'font-medium text-ink' : 'text-ink')}>{entry.item.title}</p>
                  <p className="text-[12px] text-ink-subtle">{describe(entry)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className={cn('text-[12.5px] font-medium', isExam ? 'text-rose-700 dark:text-rose-300' : 'text-ink-muted')}>
                    {formatRelativeDay(entry.date, today)}
                  </p>
                  {days > 1 && <p className="text-[11.5px] text-ink-subtle tabular">in {days} days</p>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
