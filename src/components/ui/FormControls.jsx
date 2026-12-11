import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { errorId, hintId, INPUT_CLASSES } from './formStyles.js'

/** Label + control + hint/error text. Pass the control's `id` as `htmlFor`. */
export function Field({ label, htmlFor, error, hint, optional = false, className, children }) {
  return (
    <div className={cn('min-w-0', className)}>
      {label && (
        <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline gap-1.5 text-[13px] font-medium text-ink">
          {label}
          {optional && <span className="text-[12px] font-normal text-ink-subtle">(optional)</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={errorId(htmlFor)} className="mt-1.5 text-[12.5px] text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintId(htmlFor)} className="mt-1.5 text-[12.5px] text-ink-subtle">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

const describedBy = (id, error, hint) => (error ? errorId(id) : hint ? hintId(id) : undefined)

export function TextInput({ id, error, hint, className, ...props }) {
  return (
    <input
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, error, hint)}
      className={cn(INPUT_CLASSES, 'h-10', className)}
      {...props}
    />
  )
}

export function TextArea({ id, error, hint, className, rows = 3, ...props }) {
  return (
    <textarea
      id={id}
      rows={rows}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, error, hint)}
      className={cn(INPUT_CLASSES, 'resize-y py-2 leading-6', className)}
      {...props}
    />
  )
}

/** Native select with a custom chevron. `options`: [{ value, label }] */
export function SelectInput({ id, error, hint, options, className, ...props }) {
  return (
    <div className="relative">
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={cn(INPUT_CLASSES, 'h-10 appearance-none pr-9', className)}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-subtle"
      />
    </div>
  )
}
