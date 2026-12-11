import { useId } from 'react'
import { cn } from '../../lib/cn.js'

const SIZES = {
  sm: { box: 'size-7', text: 'text-[11px]' },
  md: { box: 'size-10', text: 'text-sm' },
  lg: { box: 'size-14', text: 'text-lg' },
}

/** Hexagonal level emblem in the XP accent. */
export function LevelBadge({ level, size = 'md', className }) {
  const gradientId = useId()
  const { box, text } = SIZES[size]

  return (
    <span role="img" aria-label={`Level ${level}`} className={cn('relative grid shrink-0 place-items-center', box, className)}>
      <svg viewBox="0 0 40 44" className="absolute inset-0 size-full drop-shadow-sm" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="currentColor" className="text-xp-300" />
            <stop offset="100%" stopColor="currentColor" className="text-xp-500" />
          </linearGradient>
        </defs>
        <path
          d="M20 1.5 37.3 11.5v21L20 42.5 2.7 32.5v-21z"
          fill={`url(#${gradientId})`}
          strokeOpacity="0.4"
          className="stroke-xp-700"
        />
        <path d="M20 6 33.4 13.75v16.5L20 38 6.6 30.25v-16.5z" fill="none" stroke="white" strokeOpacity="0.4" />
      </svg>
      <span className={cn('relative font-bold text-xp-950 tabular', text)} aria-hidden="true">
        {level}
      </span>
    </span>
  )
}
