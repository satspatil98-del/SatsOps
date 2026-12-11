import { cn } from '../../lib/cn.js'

const TONES = {
  brand: 'bg-brand-500',
  xp: 'bg-linear-to-r from-xp-400 to-xp-500',
  success: 'bg-emerald-500',
}

/** Thin horizontal progress bar. `value` is 0–1. */
export function ProgressBar({ value, tone = 'brand', size = 'md', label, className }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn(
        'w-full overflow-hidden rounded-full bg-surface-muted',
        size === 'sm' ? 'h-1' : size === 'lg' ? 'h-2.5' : 'h-1.5',
        className,
      )}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-700 ease-out', TONES[tone])}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}
