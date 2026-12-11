import { cn } from '../../lib/cn.js'

const TONES = {
  brand: 'text-brand-500',
  success: 'text-emerald-500',
  xp: 'text-xp-500',
}

/** Small circular progress indicator. `value` is 0–1. Decorative: pair it with visible text. */
export function ProgressRing({ value, size = 40, stroke = 4, tone = 'brand', className }) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.min(1, Math.max(0, value))

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={cn('-rotate-90', className)} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-surface-muted" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        strokeWidth={stroke}
        strokeLinecap="round"
        stroke="currentColor"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - clamped)}
        className={cn('transition-[stroke-dashoffset] duration-700 ease-out', TONES[tone])}
      />
    </svg>
  )
}
