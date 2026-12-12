import { Card } from '../../../components/ui/Card.jsx'
import { cn } from '../../../lib/cn.js'
import { describeMarkers, formatDayLabel, formatRangeLabel, getMonthGrid } from '../../../lib/calendar.js'
import { parseDateKey } from '../../../lib/dates.js'
import { WEEK_DAYS } from '../../../lib/timetable.js'
import { EVENT_STYLES, MARKER_DOTS } from '../../../components/timetable/calendarStyles.js'
import { MarkerDots } from './MarkerDots.jsx'

const MAX_CHIPS = 2

const LEGEND = [
  ['class', 'Classes'],
  ['exam', 'Exams'],
  ['event', 'Events'],
  ['due', 'Tasks due'],
]

function DotCount({ kind, value }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn('size-1.5 rounded-full', MARKER_DOTS[kind])} />
      {value}
    </span>
  )
}

/** The month as whole weeks. Selecting a date shows its agenda alongside. */
export function MonthGrid({ date, today, getMarkers, onSelect }) {
  return (
    <Card className="p-2 sm:p-3">
      <div className="grid grid-cols-7 gap-1 pb-1" aria-hidden="true">
        {WEEK_DAYS.map((day) => (
          <span key={day.value} className="text-center text-[11px] font-medium tracking-wide text-ink-subtle uppercase">
            <span className="sm:hidden">{day.initial}</span>
            <span className="hidden sm:inline">{day.short}</span>
          </span>
        ))}
      </div>
      <div role="group" aria-label={formatRangeLabel('month', date)} className="grid grid-cols-7 gap-1">
        {getMonthGrid(date).map(({ dateKey, isCurrentMonth }) => {
          const isSelected = dateKey === date
          const isToday = dateKey === today
          const markers = getMarkers(dateKey)
          const extra = markers.events.length - MAX_CHIPS
          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => onSelect(dateKey)}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              aria-label={`${formatDayLabel(dateKey, { withYear: true })}${isToday ? ', today' : ''}${describeMarkers(markers)}`}
              className={cn(
                'flex min-h-14 min-w-0 flex-col items-center gap-1 rounded-lg p-1 text-left transition-[background-color,box-shadow] duration-150 sm:min-h-24 sm:items-stretch sm:p-1.5',
                isSelected ? 'bg-brand-50 ring-2 ring-brand-500 dark:bg-brand-500/10' : 'hover:bg-surface-hover',
                !isCurrentMonth && !isSelected && 'opacity-45',
              )}
            >
              <span
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold tabular',
                  isToday ? 'bg-brand-600 text-white' : 'text-ink',
                )}
              >
                {parseDateKey(dateKey).getDate()}
              </span>
              <MarkerDots markers={markers} className="sm:hidden" />
              <span className="hidden min-w-0 flex-col gap-0.5 sm:flex" aria-hidden="true">
                {markers.events.slice(0, MAX_CHIPS).map((event) => (
                  <span key={event.id} className={cn('truncate rounded-sm border-l-2 px-1 text-[11px] leading-4 font-medium text-ink', EVENT_STYLES[event.type] ?? EVENT_STYLES.event)}>
                    {event.title}
                  </span>
                ))}
                {extra > 0 && <span className="px-1 text-[10.5px] text-ink-subtle">+{extra} more</span>}
                {(markers.classCount > 0 || markers.dueCount > 0) && (
                  <span className="flex items-center gap-2 px-1 text-[10.5px] text-ink-subtle tabular">
                    {markers.classCount > 0 && <DotCount kind="class" value={markers.classCount} />}
                    {markers.dueCount > 0 && <DotCount kind="due" value={markers.dueCount} />}
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-1 pt-2 text-[11.5px] text-ink-subtle" aria-label="Legend">
        {LEGEND.map(([kind, label]) => (
          <li key={kind} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={cn('size-2 rounded-full', MARKER_DOTS[kind])} />
            {label}
          </li>
        ))}
      </ul>
    </Card>
  )
}
