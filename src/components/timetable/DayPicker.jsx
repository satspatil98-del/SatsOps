import { cn } from '../../lib/cn.js'
import { WEEK_DAYS } from '../../lib/timetable.js'

/** Seven toggle buttons, Monday first, for the days a class repeats on. */
export function DayPicker({ value, onChange, labelledBy, size = 'md' }) {
  const toggle = (day) => onChange(value.includes(day) ? value.filter((item) => item !== day) : [...value, day].sort((a, b) => a - b))
  return (
    <div role="group" aria-labelledby={labelledBy} className="grid grid-cols-7 gap-1.5">
      {WEEK_DAYS.map((day) => {
        const isSelected = value.includes(day.value)
        return (
          <button
            key={day.value}
            type="button"
            aria-pressed={isSelected}
            aria-label={day.label}
            onClick={() => toggle(day.value)}
            className={cn(
              'rounded-lg border font-medium transition-colors duration-150',
              size === 'sm' ? 'h-10 text-[12.5px] sm:h-8' : 'h-10 text-[13px]',
              isSelected
                ? 'border-brand-600 bg-brand-600 text-white'
                : 'border-line bg-surface text-ink-muted hover:bg-surface-hover hover:text-ink',
            )}
          >
            {day.short}
          </button>
        )
      })}
    </div>
  )
}
