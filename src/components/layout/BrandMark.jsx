import { cn } from '../../lib/cn.js'

/** SatsOps logo: an orbit mark plus optional wordmark. */
export function BrandMark({ showWordmark = true, className }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="8" className="fill-brand-600" />
        <circle cx="16" cy="16" r="3.5" fill="white" />
        <ellipse
          cx="16"
          cy="16"
          rx="10"
          ry="5.5"
          fill="none"
          stroke="white"
          strokeOpacity="0.85"
          strokeWidth="1.75"
          transform="rotate(-30 16 16)"
        />
        <circle cx="24.2" cy="11.4" r="1.9" className="fill-xp-400" />
      </svg>
      {showWordmark && (
        <span className="text-[15px] font-semibold tracking-tight text-ink">
          Sats<span className="text-brand-600 dark:text-brand-400">Ops</span>
        </span>
      )}
    </span>
  )
}
