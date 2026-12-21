import { cn } from '../../lib/cn.js'

/** An on/off switch (`role="switch"`). Name it with `label`, or `labelledBy` when visible text names it. */
export function Switch({ checked, onChange, label, labelledBy, describedBy, disabled = false, className }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        // A 40px-tall tap area around a 24px track.
        'group relative inline-flex h-10 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative h-6 w-11 rounded-full border transition-colors duration-150 ease-out group-focus-visible:ring-2 group-focus-visible:ring-brand-500 group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-surface',
          checked ? 'border-brand-600 bg-brand-600' : 'border-line-strong bg-surface-muted',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 size-[18px] rounded-full bg-white shadow-sm transition-transform duration-150 ease-out',
            checked && 'translate-x-5',
          )}
        />
      </span>
    </button>
  )
}
