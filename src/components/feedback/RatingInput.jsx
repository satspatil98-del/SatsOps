import { Star } from 'lucide-react'
import { FEEDBACK_RATINGS } from '../../lib/feedback.js'
import { cn } from '../../lib/cn.js'

/** 1–5 rating as a row of stars (native radio buttons, so arrow keys work). */
export function RatingInput({ name, value, onChange, error, describedBy }) {
  const selected = FEEDBACK_RATINGS.find((option) => option.value === value)

  return (
    <div>
      <div className="flex items-center gap-1">
        {FEEDBACK_RATINGS.map((option) => {
          const isLit = value >= option.value
          return (
            <label
              key={option.value}
              title={option.label}
              className="group grid size-10 cursor-pointer place-items-center rounded-lg transition-colors duration-150 hover:bg-surface-hover has-focus-visible:ring-3 has-focus-visible:ring-brand-500/30"
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                aria-label={`${option.value} out of 5: ${option.label}`}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
                className="sr-only"
              />
              <Star
                size={24}
                aria-hidden="true"
                className={cn(
                  'transition-[color,fill,transform] duration-150 group-active:scale-90',
                  isLit ? 'fill-brand-500 text-brand-500 dark:fill-brand-400 dark:text-brand-400' : 'text-line-strong',
                )}
              />
            </label>
          )
        })}
        <span className="ml-2 text-[13px] font-medium text-ink-muted" aria-hidden="true">
          {selected?.label}
        </span>
      </div>
    </div>
  )
}
