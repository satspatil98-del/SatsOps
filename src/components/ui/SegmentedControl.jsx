import { cn } from '../../lib/cn.js'

/**
 * A row of mutually exclusive options (radio group semantics).
 * options: [{ value, label, icon? }]
 */
export function SegmentedControl({ label, options, value, onChange, className }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex rounded-lg bg-surface-muted p-1', className)}>
      {options.map(({ value: optionValue, label: optionLabel, icon: Icon }) => {
        const isSelected = optionValue === value
        return (
          <button
            key={optionValue}
            type="button"
            role="radio"
            aria-checked={isSelected}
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
