import { Check } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { PRIORITY_STYLES } from './priorityStyles.js'

/** Round completion checkbox whose ring colour reflects the task priority. */
export function TaskCheckbox({ checked, onChange, priority = 4, label }) {
  return (
    <span className="relative grid size-6 shrink-0 place-items-center">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={label}
        className={cn(
          'peer size-[18px] cursor-pointer appearance-none rounded-full border-[1.5px] transition-[background-color,border-color,transform] duration-150 hover:scale-110',
          checked ? 'border-brand-600 bg-brand-600' : cn(PRIORITY_STYLES[priority].ring, 'hover:bg-surface-hover'),
        )}
      />
      {/* Enlarge the touch target without changing the visual size. */}
      <span className="pointer-events-none absolute -inset-2" aria-hidden="true" />
      {checked && (
        <Check
          size={12}
          strokeWidth={3}
          aria-hidden="true"
          className="pointer-events-none absolute text-white motion-safe:animate-pop"
        />
      )}
    </span>
  )
}
