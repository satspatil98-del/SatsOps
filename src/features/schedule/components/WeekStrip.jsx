import { cn } from '../../../lib/cn.js'
import { describeMarkers, formatDayLabel, getWeekDates } from '../../../lib/calendar.js'
import { formatWeekdayShort, parseDateKey } from '../../../lib/dates.js'
import { MarkerDots } from './MarkerDots.jsx'

/** Seven day pills for the selected week, with dots for classes, exams, events and due tasks. */
export function WeekStrip({ date, today, getMarkers, onSelect }) {
  return (
    <div role="group" aria-label="Days this week" className="grid grid-cols-7 gap-1 rounded-xl border border-line bg-surface p-1.5 shadow-card">
      {getWeekDates(date).map((dateKey) => {
        const isSelected = dateKey === date
        const isToday = dateKey === today
        const markers = getMarkers(dateKey)
        return (
          <button
            key={dateKey}
            type="button"
            onClick={() => onSelect(dateKey)}
            aria-pressed={isSelected}
            aria-current={isToday ? 'date' : undefined}
            aria-label={`${formatDayLabel(dateKey)}${isToday ? ', today' : ''}${describeMarkers(markers)}`}
            className={cn(
              'flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg py-1.5 transition-[background-color,color,transform] duration-150 ease-out active:scale-95',
              isSelected ? 'bg-brand-600 text-white shadow-card' : 'text-ink hover:bg-surface-hover',
            )}
          >
            <span className={cn('text-[11px] font-medium uppercase tracking-wide', isSelected ? 'text-white/80' : isToday ? 'text-brand-600 dark:text-brand-300' : 'text-ink-subtle')}>
              {formatWeekdayShort(dateKey)}
            </span>
            <span className={cn('text-[17px] leading-none font-semibold tabular', !isSelected && isToday && 'text-brand-600 dark:text-brand-300')}>
              {parseDateKey(dateKey).getDate()}
            </span>
            <MarkerDots markers={markers} isInverted={isSelected} />
          </button>
        )
      })}
    </div>
  )
}
