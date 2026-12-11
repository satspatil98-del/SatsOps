import { CalendarClock, MapPin } from 'lucide-react'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { cn } from '../../../lib/cn.js'
import { formatTime } from '../../../lib/dates.js'
import { groupFixedEventsByDay } from '../../../lib/timetable.js'
import { CATEGORY_STYLES } from '../../../components/timetable/timetableStyles.js'

function Block({ fixedEvent, onEdit, compact }) {
  return (
    <button
      type="button"
      onClick={() => onEdit(fixedEvent)}
      aria-label={`${fixedEvent.title}, ${formatTime(fixedEvent.startTime)} to ${formatTime(fixedEvent.endTime)}. Edit`}
      className={cn(
        'w-full rounded-md border-l-[3px] px-2.5 py-2 text-left transition-[filter,transform] duration-150 hover:brightness-[0.97] active:scale-[0.99] dark:hover:brightness-125',
        CATEGORY_STYLES[fixedEvent.category] ?? CATEGORY_STYLES.other,
      )}
    >
      <p className={cn('font-medium text-ink', compact ? 'text-[12.5px] leading-4' : 'text-[13px]')}>{fixedEvent.title}</p>
      <p className="mt-0.5 text-[11.5px] text-ink-muted tabular">
        {formatTime(fixedEvent.startTime)} – {formatTime(fixedEvent.endTime)}
      </p>
      {fixedEvent.location && (
        <p className="mt-0.5 flex items-center gap-1 truncate text-[11.5px] text-ink-subtle">
          <MapPin size={11} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{fixedEvent.location}</span>
        </p>
      )}
    </button>
  )
}

/** Weekly grid on large screens, a day-by-day list on smaller ones. */
export function WeeklyTimetable({ fixedEvents, todayWeekday, onEdit }) {
  const days = groupFixedEventsByDay(fixedEvents)
  const totalBlocks = fixedEvents.reduce((total, event) => total + event.daysOfWeek.length, 0)

  return (
    <Card aria-labelledby="weekly-title">
      <CardHeader icon={CalendarClock} title="Weekly timetable" titleId="weekly-title" meta={`${totalBlocks} blocks a week`} />

      {/* ≥ lg: seven columns */}
      <div className="hidden grid-cols-7 gap-2 px-4 pb-4 lg:grid">
        {days.map((day) => (
          <div key={day.value} className="min-w-0">
            <p
              className={cn(
                'mb-2 rounded-md py-1 text-center text-[12px] font-semibold',
                day.value === todayWeekday ? 'bg-brand-600 text-white' : 'text-ink-muted',
              )}
            >
              {day.short}
            </p>
            <div className="space-y-1.5">
              {day.events.length ? (
                day.events.map((event) => <Block key={event.id} fixedEvent={event} onEdit={onEdit} compact />)
              ) : (
                <p className="rounded-md border border-dashed border-line py-3 text-center text-[11.5px] text-ink-subtle">Free</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* < lg: one row per day */}
      <ol className="divide-y divide-line border-t border-line lg:hidden">
        {days.map((day) => (
          <li key={day.value} className="flex gap-3 px-4 py-3">
            <p
              className={cn(
                'w-12 shrink-0 pt-2 text-[12.5px] font-semibold',
                day.value === todayWeekday ? 'text-brand-600 dark:text-brand-300' : 'text-ink-muted',
              )}
            >
              {day.short}
              {day.value === todayWeekday && <span className="block text-[11px] font-normal">Today</span>}
            </p>
            <div className="grid min-w-0 flex-1 grid-cols-1 gap-1.5 sm:grid-cols-2">
              {day.events.length ? (
                day.events.map((event) => <Block key={event.id} fixedEvent={event} onEdit={onEdit} />)
              ) : (
                <p className="py-2 text-[13px] text-ink-subtle">Free</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  )
}
