import markUrl from '../../assets/satsops-mark.png'
import { cn } from '../../lib/cn.js'

/**
 * SatsOps logo: the mark (an S that climbs into an arrow, with calendar rings
 * and a clock) plus an optional wordmark. The mark is drawn from
 * docs/brand/satsops-mark.png.
 */
export function BrandMark({ showWordmark = true, className }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <img src={markUrl} alt="" width="24" height="32" draggable="false" className="h-8 w-auto shrink-0 select-none" />
      {showWordmark && (
        <span className="text-[16px] font-bold tracking-tight text-ink">
          Sats<span className="text-brand-600 dark:text-brand-400">Ops</span>
        </span>
      )}
    </span>
  )
}
