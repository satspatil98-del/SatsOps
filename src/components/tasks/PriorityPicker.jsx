import { Flag } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { PRIORITIES } from '../../lib/tasks.js'
import { PRIORITY_STYLES } from './priorityStyles.js'

const SELECTED = {
  1: 'border-rose-300 bg-rose-50 dark:border-rose-500/40 dark:bg-rose-500/10',
  2: 'border-orange-300 bg-orange-50 dark:border-orange-500/40 dark:bg-orange-500/10',
  3: 'border-sky-300 bg-sky-50 dark:border-sky-500/40 dark:bg-sky-500/10',
  4: 'border-line-strong bg-surface-muted',
}

/** Four-option radio group for task priority. */
export function PriorityPicker({ value, onChange, labelledBy }) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-4 gap-2">
      {[1, 2, 3, 4].map((priority) => {
        const isSelected = value === priority
        return (
          <button
            key={priority}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={`${PRIORITIES[priority].short} ${PRIORITIES[priority].label}`}
            onClick={() => onChange(priority)}
            className={cn(
              'flex h-10 items-center justify-center gap-1.5 rounded-lg border text-[13px] font-medium transition-colors duration-150',
              isSelected ? SELECTED[priority] : 'border-line bg-surface hover:bg-surface-hover',
              PRIORITY_STYLES[priority].text,
            )}
          >
            <Flag size={13} aria-hidden="true" className={cn(isSelected && 'fill-current')} />
            {PRIORITIES[priority].short}
            <span className="hidden font-normal text-ink-muted sm:inline">{PRIORITIES[priority].label}</span>
          </button>
        )
      })}
    </div>
  )
}
