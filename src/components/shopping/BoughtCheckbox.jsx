import { Check } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { SHOPPING_PRIORITY_STYLES } from './shoppingStyles.js'

/** Round "bought" tick whose ring colour shows the item's priority. */
export function BoughtCheckbox({ checked, onChange, priority, label }) {
  return (
    <span className="relative grid size-6 shrink-0 place-items-center">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={label}
        className={cn(
          'peer size-[18px] cursor-pointer appearance-none rounded-full border-[1.5px] transition-[background-color,border-color,transform] duration-150 hover:scale-110',
          checked
            ? 'border-emerald-600 bg-emerald-600'
            : cn(SHOPPING_PRIORITY_STYLES[priority]?.ring ?? 'border-line-strong', 'hover:bg-surface-hover'),
        )}
      />
      {/* Enlarge the touch target without changing the visual size. */}
      <span className="pointer-events-none absolute -inset-2" aria-hidden="true" />
      {checked && (
        <Check size={12} strokeWidth={3} aria-hidden="true" className="pointer-events-none absolute text-white motion-safe:animate-pop" />
      )}
    </span>
  )
}
