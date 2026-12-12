import { useNow } from '../../hooks/useNow.js'
import { cn } from '../../lib/cn.js'
import { getSkyPeriod } from '../../lib/sky.js'

/**
 * Decorative glow behind the top of the page, coloured for the time of day
 * (dawn, day, dusk or night). Styles live in index.css under `.sky`.
 */
export function SkyBackdrop({ className }) {
  const now = useNow()
  return (
    <div
      aria-hidden="true"
      data-period={getSkyPeriod(now)}
      className={cn('sky pointer-events-none fixed inset-x-0 top-0 h-[min(720px,90vh)] overflow-hidden', className)}
    >
      <span className="sky-light sky-light-1" />
      <span className="sky-light sky-light-2" />
      <span className="sky-light sky-light-3" />
    </div>
  )
}
