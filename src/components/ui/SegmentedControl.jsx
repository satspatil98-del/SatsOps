import { cn } from '../../lib/cn.js'

const NEXT_KEYS = ['ArrowRight', 'ArrowDown']
const PREVIOUS_KEYS = ['ArrowLeft', 'ArrowUp']

/**
 * A row of mutually exclusive options (radio group semantics): Tab reaches
 * the selected option and the arrow keys move the selection.
 * options: [{ value, label, icon? }]
 */
export function SegmentedControl({ label, options, value, onChange, className }) {
  const selectedIndex = options.findIndex((option) => option.value === value)

  const handleKeyDown = (event) => {
    const offset = NEXT_KEYS.includes(event.key) ? 1 : PREVIOUS_KEYS.includes(event.key) ? -1 : 0
    if (!offset) return
    event.preventDefault()
    const nextIndex = (Math.max(selectedIndex, 0) + offset + options.length) % options.length
    onChange(options[nextIndex].value)
    event.currentTarget.querySelectorAll('[role="radio"]')[nextIndex]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={handleKeyDown}
      className={cn('inline-flex rounded-lg bg-surface-muted p-1', className)}
    >
      {options.map(({ value: optionValue, label: optionLabel, icon: Icon }, index) => {
        const isSelected = optionValue === value
        return (
          <button
            key={optionValue}
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={isSelected || (selectedIndex === -1 && index === 0) ? 0 : -1}
            onClick={() => onChange(optionValue)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-150',
              isSelected ? 'bg-surface text-ink shadow-card' : 'text-ink-muted hover:text-ink',
            )}
          >
            {Icon && <Icon size={14} aria-hidden="true" />}
            {optionLabel}
          </button>
        )
      })}
    </div>
  )
}
