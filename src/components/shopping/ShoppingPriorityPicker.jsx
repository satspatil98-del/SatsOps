import { cn } from '../../lib/cn.js'
import { SHOPPING_PRIORITIES } from '../../lib/shopping.js'
import { SHOPPING_PRIORITY_STYLES } from './shoppingStyles.js'

const NEXT_KEYS = ['ArrowRight', 'ArrowDown']
const PREVIOUS_KEYS = ['ArrowLeft', 'ArrowUp']

/** High / Medium / Low as a radio group; the arrow keys move the choice. */
export function ShoppingPriorityPicker({ value, onChange, labelledBy }) {
  const selectedIndex = SHOPPING_PRIORITIES.findIndex((priority) => priority.key === value)

  const handleKeyDown = (event) => {
    const offset = NEXT_KEYS.includes(event.key) ? 1 : PREVIOUS_KEYS.includes(event.key) ? -1 : 0
    if (!offset) return
    event.preventDefault()
    const nextIndex = (Math.max(selectedIndex, 0) + offset + SHOPPING_PRIORITIES.length) % SHOPPING_PRIORITIES.length
    onChange(SHOPPING_PRIORITIES[nextIndex].key)
    event.currentTarget.querySelectorAll('[role="radio"]')[nextIndex]?.focus()
  }

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} onKeyDown={handleKeyDown} className="grid grid-cols-3 gap-2">
      {SHOPPING_PRIORITIES.map(({ key, label, hint }, index) => {
        const isSelected = value === key
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={isSelected || (selectedIndex === -1 && index === 0) ? 0 : -1}
            onClick={() => onChange(key)}
            className={cn(
              'flex min-h-10 flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-center transition-colors duration-150',
              isSelected ? SHOPPING_PRIORITY_STYLES[key].selected : 'border-line bg-surface text-ink hover:bg-surface-hover',
            )}
          >
            <span className="flex items-center gap-1.5 text-[13px] font-semibold">
              <span aria-hidden="true" className={cn('size-2 rounded-full', SHOPPING_PRIORITY_STYLES[key].dot)} />
              {label}
            </span>
            <span className="hidden text-[11.5px] font-normal text-ink-muted sm:block">{hint}</span>
          </button>
        )
      })}
    </div>
  )
}
