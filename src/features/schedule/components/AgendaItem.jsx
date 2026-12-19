import { CalendarDays, GraduationCap, ListChecks, Lock, MapPin } from 'lucide-react'
import { TaskCheckbox } from '../../../components/tasks/TaskCheckbox.jsx'
import { Badge } from '../../../components/ui/Badge.jsx'
import { cn } from '../../../lib/cn.js'
import { describeTimelineItem, getItemKindLabel } from '../../../lib/calendar.js'
import { formatDuration, formatTime, timeToMinutes } from '../../../lib/dates.js'
import { getItemBlockStyle } from '../../../components/timetable/calendarStyles.js'

function KindIcon({ item }) {
  if (item.kind === 'task') return <ListChecks size={12} aria-hidden="true" className="shrink-0" />
  if (item.kind === 'fixed') return <Lock size={12} aria-hidden="true" className="shrink-0" />
  const Icon = item.eventType === 'exam' ? GraduationCap : CalendarDays
  return <Icon size={12} aria-hidden="true" className="shrink-0" />
}

/**
 * One timed entry in the day agenda. Tapping it opens its editor; planned
 * task blocks also get a checkbox. `status` is 'past' | 'current' | 'upcoming'.
 */
export function AgendaItem({ item, status, onOpen, onToggleTask }) {
  const isExam = item.kind === 'event' && item.eventType === 'exam'
  const minutes = timeToMinutes(item.endTime) - timeToMinutes(item.startTime)

  return (
    <li className={cn('flex gap-3 py-1', (status === 'past' || item.isCompleted) && 'opacity-60')}>
      <div className="w-[58px] shrink-0 pt-2.5 text-right text-[11.5px] leading-4 text-ink-subtle tabular">
        <p className="font-medium text-ink-muted">{formatTime(item.startTime)}</p>
        <p>{formatTime(item.endTime)}</p>
      </div>
      <div
        className={cn(
          'flex min-w-0 flex-1 items-start gap-2.5 rounded-lg px-3 py-2.5 transition-shadow duration-150 hover:shadow-card',
          getItemBlockStyle(item),
          status === 'current' && 'ring-2 ring-brand-500/40',
        )}
      >
        {item.kind === 'task' && (
          <span className="pt-px">
            <TaskCheckbox
              checked={item.isCompleted}
              onChange={() => onToggleTask(item.taskId, item.occurrenceDate)}
              priority={item.priority}
              label={item.isCompleted ? `Mark “${item.title}” as not done` : `Mark “${item.title}” as done`}
            />
          </span>
        )}
        <button type="button" onClick={() => onOpen(item)} aria-label={describeTimelineItem(item)} className="min-w-0 flex-1 text-left">
          <span className={cn('block text-[13.5px] leading-5 font-semibold text-ink', item.isCompleted && 'line-through decoration-line-strong')}>
            {item.title}
          </span>
          <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-ink-muted">
            <span className={cn('inline-flex items-center gap-1', isExam && 'font-medium text-rose-700 dark:text-rose-300')}>
              <KindIcon item={item} />
              {item.kind === 'task' ? item.category : getItemKindLabel(item)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular">{formatDuration(minutes)}</span>
            {item.location && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPin size={12} aria-hidden="true" className="shrink-0" />
                  <span className="truncate">{item.location}</span>
                </span>
              </>
            )}
          </span>
        </button>
        {status === 'current' && <Badge tone="brand">Now</Badge>}
      </div>
    </li>
  )
}
