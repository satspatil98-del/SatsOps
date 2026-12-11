import { cn } from '../../../lib/cn.js'
import { formatWeekdayShort, parseDateKey } from '../../../lib/dates.js'

/** Weekday and day number in a tile; filled with the brand colour on today. */
export function DateBadge({ dateKey, isToday, size = 'md' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 flex-col items-center justify-center rounded-xl leading-none',
        size === 'sm' ? 'size-10 gap-0.5' : 'size-12 gap-1',
        isToday ? 'bg-brand-600 text-white shadow-card' : 'bg-surface-muted text-ink',
      )}
    >
      <span className={cn('text-[10px] font-semibold tracking-wide uppercase', isToday ? 'text-white/80' : 'text-ink-subtle')}>
        {formatWeekdayShort(dateKey)}
      </span>
      <span className={cn('font-semibold tabular', size === 'sm' ? 'text-[15px]' : 'text-lg')}>{parseDateKey(dateKey).getDate()}</span>
    </span>
  )
}
