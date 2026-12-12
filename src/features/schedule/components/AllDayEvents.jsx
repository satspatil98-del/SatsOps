import { CalendarDays, GraduationCap } from 'lucide-react'
import { cn } from '../../../lib/cn.js'
import { getEventBlockStyle } from '../../../components/timetable/calendarStyles.js'

/** All-day exams and events as tappable chips. */
export function AllDayEvents({ events, onOpen, className }) {
  if (events.length === 0) return null
  return (
    <ul className={cn('flex flex-wrap gap-1.5', className)} aria-label="All day">
      {events.map((event) => {
        const isExam = event.type === 'exam'
        const Icon = isExam ? GraduationCap : CalendarDays
        return (
          <li key={event.id}>
            <button
              type="button"
              onClick={() => onOpen(event)}
              aria-label={`${event.title}, all day, ${isExam ? 'Exam' : 'Event'}`}
              className={cn('inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-[12.5px] font-medium text-ink', getEventBlockStyle(event))}
            >
              <Icon size={13} aria-hidden="true" className={cn('shrink-0', isExam ? 'text-rose-600 dark:text-rose-400' : 'text-fuchsia-600 dark:text-fuchsia-400')} />
              <span className="truncate">{event.title}</span>
              <span className="shrink-0 text-[11px] font-normal text-ink-subtle">All day</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
