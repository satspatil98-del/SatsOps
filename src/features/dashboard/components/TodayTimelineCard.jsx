import { CalendarDays, CalendarOff, GraduationCap, Lock, MapPin } from 'lucide-react'
import { PRIORITY_STYLES } from '../../../components/tasks/priorityStyles.js'
import { Badge } from '../../../components/ui/Badge.jsx'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { CardLink } from '../../../components/ui/CardLink.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { cn } from '../../../lib/cn.js'
import { formatTime, minutesToTime } from '../../../lib/dates.js'
import { getTimelineStatus } from '../../../lib/schedule.js'
import { useDashboardData } from '../useDashboardData.js'

function NowMarker({ nowMinutes }) {
  return (
    <li className="relative flex items-center gap-3 py-1" aria-label="Current time">
      <span className="w-[58px] shrink-0 text-right text-[11.5px] font-semibold text-brand-600 dark:text-brand-300 tabular">
        {formatTime(minutesToTime(nowMinutes))}
      </span>
      <span className="relative z-10 size-2.5 shrink-0 rounded-full bg-brand-500 ring-4 ring-brand-500/15" aria-hidden="true" />
      <span className="h-px flex-1 bg-brand-500/50" aria-hidden="true" />
    </li>
  )
}

const DOT_CLASSES = {
  fixed: 'bg-zinc-400 dark:bg-zinc-500',
  exam: 'bg-rose-500',
  event: 'bg-brand-500',
}

function ItemMeta({ item }) {
  if (item.kind === 'task') {
    return <span>{item.isCompleted ? 'Task · done' : `Task · ${item.category}`}</span>
  }
  const isExam = item.kind === 'event' && item.eventType === 'exam'
  const Icon = item.kind === 'fixed' ? Lock : isExam ? GraduationCap : CalendarDays
  const label = item.kind === 'fixed' ? 'Fixed' : isExam ? 'Exam' : 'Event'
  return (
    <>
      <Icon size={11} aria-hidden="true" className={cn('shrink-0', isExam && 'text-rose-600 dark:text-rose-400')} />
      <span className={cn(isExam && 'font-medium text-rose-700 dark:text-rose-300')}>{label}</span>
      {item.location && (
        <>
          <span aria-hidden="true">·</span>
          <MapPin size={11} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{item.location}</span>
        </>
      )}
    </>
  )
}

function TimelineItem({ item, status }) {
  const isPast = status === 'past' || item.isCompleted
  const dotClass =
    item.kind === 'task'
      ? PRIORITY_STYLES[item.priority].dot
      : DOT_CLASSES[item.kind === 'event' ? item.eventType : 'fixed'] ?? DOT_CLASSES.event

  return (
    <li className={cn('relative flex gap-3 py-1.5', isPast && 'opacity-55')}>
      <div className="w-[58px] shrink-0 pt-2 text-right text-[11.5px] leading-4 text-ink-subtle tabular">
        <p className="font-medium text-ink-muted">{formatTime(item.startTime)}</p>
        <p>{formatTime(item.endTime)}</p>
      </div>
      <span
        aria-hidden="true"
        className={cn(
          'relative z-10 mt-3 size-2.5 shrink-0 rounded-full ring-4 ring-surface',
          dotClass,
        )}
      />
      <div
        className={cn(
          'min-w-0 flex-1 rounded-lg border px-3 py-2 transition-colors',
          status === 'current'
            ? 'border-brand-200 bg-brand-50/70 dark:border-brand-500/30 dark:bg-brand-500/10'
            : 'border-transparent bg-surface-muted/70',
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className={cn('text-[13px] leading-5 font-medium text-ink', item.isCompleted && 'line-through decoration-line-strong')}>
            {item.title}
          </p>
          {status === 'current' && <Badge tone="brand">Now</Badge>}
        </div>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-ink-subtle">
          <ItemMeta item={item} />
        </p>
      </div>
    </li>
  )
}

export function TodayTimelineCard({ className }) {
  const { timeline, nowMinutes } = useDashboardData()
  const statuses = timeline.map((item) => getTimelineStatus(item, nowMinutes))
  const hasCurrent = statuses.includes('current')
  // Show a "now" line before the first upcoming item when nothing is in progress.
  const markerIndex = hasCurrent ? -1 : statuses.indexOf('upcoming')
  const taskCount = timeline.filter((item) => item.kind === 'task').length

  return (
    <Card className={cn('flex flex-col', className)} aria-labelledby="timeline-title">
      <CardHeader
        icon={CalendarDays}
        title="Today’s schedule"
        titleId="timeline-title"
        meta={`${timeline.length - taskCount} fixed · ${taskCount} planned`}
        action={<CardLink to="/schedule">Schedule</CardLink>}
      />
      {timeline.length === 0 ? (
        <EmptyState icon={CalendarOff} title="Nothing scheduled today" description="Classes, exams and planned task blocks will appear here." />
      ) : (
        <ol className="relative px-4 pb-4">
          {/* Vertical rail behind the dots. */}
          <span aria-hidden="true" className="absolute top-3 bottom-6 left-[91px] w-px bg-line" />
          {timeline.map((item, index) => (
            <TimelineFragment key={item.id} showMarker={index === markerIndex} nowMinutes={nowMinutes}>
              <TimelineItem item={item} status={statuses[index]} />
            </TimelineFragment>
          ))}
          {markerIndex === -1 && !hasCurrent && <NowMarker nowMinutes={nowMinutes} />}
        </ol>
      )}
    </Card>
  )
}

function TimelineFragment({ showMarker, nowMinutes, children }) {
  return (
    <>
      {showMarker && <NowMarker nowMinutes={nowMinutes} />}
      {children}
    </>
  )
}
