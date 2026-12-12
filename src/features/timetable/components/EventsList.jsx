import { useState } from 'react'
import { CalendarDays, CalendarX2, FileText, GraduationCap, MapPin, ScanText } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge.jsx'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { cn } from '../../../lib/cn.js'
import { formatTime, parseDateKey } from '../../../lib/dates.js'
import { formatCountdown, splitEventsByDate } from '../../../lib/timetable.js'

function DateTile({ dateKey, isExam }) {
  const date = parseDateKey(dateKey)
  return (
    <span
      className={cn(
        'flex size-12 shrink-0 flex-col items-center justify-center rounded-lg leading-none',
        isExam ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300' : 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300',
      )}
    >
      <span className="text-[10.5px] font-semibold uppercase">{date.toLocaleDateString('en-IN', { month: 'short' })}</span>
      <span className="mt-0.5 text-lg font-semibold tabular">{date.getDate()}</span>
    </span>
  )
}

function EventRow({ event, today, onEdit }) {
  const isExam = event.type === 'exam'
  const time = event.startTime
    ? `${formatTime(event.startTime)}${event.endTime ? ` – ${formatTime(event.endTime)}` : ''}`
    : 'All day'

  return (
    <li>
      <button
        type="button"
        onClick={() => onEdit(event)}
        className="flex w-full items-center gap-3.5 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-surface-hover"
      >
        <DateTile dateKey={event.date} isExam={isExam} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium break-words text-ink">{event.title}</span>
            <Badge tone={isExam ? 'danger' : 'brand'} icon={isExam ? GraduationCap : CalendarDays}>
              {isExam ? 'Exam' : 'Event'}
            </Badge>
            {event.source === 'photo' && <Badge icon={ScanText}>From photo</Badge>}
            {event.source === 'file' && (
              <span title={event.sourceFile ? `Added from ${event.sourceFile}` : undefined}>
                <Badge icon={FileText}>From file</Badge>
              </span>
            )}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-ink-subtle tabular">
            <span>{time}</span>
            {event.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} aria-hidden="true" />
                {event.location}
              </span>
            )}
          </span>
        </span>
        <span className={cn('shrink-0 text-[12.5px] font-medium', event.date === today ? 'text-rose-600 dark:text-rose-400' : 'text-ink-muted')}>
          {formatCountdown(event.date, today)}
        </span>
      </button>
    </li>
  )
}

/** Upcoming one-off exams and events, with past ones behind a toggle. */
export function EventsList({ events, today, onEdit }) {
  const [showPast, setShowPast] = useState(false)
  const { upcoming, past } = splitEventsByDate(events, today)
  const exams = upcoming.filter((event) => event.type === 'exam').length

  return (
    <Card aria-labelledby="events-title">
      <CardHeader
        icon={GraduationCap}
        title="Exams and events"
        titleId="events-title"
        meta={`${exams} ${exams === 1 ? 'exam' : 'exams'} coming up`}
      />
      {upcoming.length === 0 ? (
        <EmptyState
          icon={CalendarX2}
          title="Nothing coming up"
          description="Add an exam or event, or capture one from a photo of an email or notice."
          className="py-8"
        />
      ) : (
        <ul className="px-3 pb-3">
          {upcoming.map((event) => (
            <EventRow key={event.id} event={event} today={today} onEdit={onEdit} />
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <div className="border-t border-line px-3 py-2">
          <button
            type="button"
            onClick={() => setShowPast((value) => !value)}
            aria-expanded={showPast}
            className="rounded-md px-2 py-1.5 text-[13px] font-medium text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            {showPast ? 'Hide past events' : `Show past events (${past.length})`}
          </button>
          {showPast && (
            <ul className="pb-1 opacity-75">
              {past.map((event) => (
                <EventRow key={event.id} event={event} today={today} onEdit={onEdit} />
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  )
}
