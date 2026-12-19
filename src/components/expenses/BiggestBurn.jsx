import { Flame } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { formatMoney } from '../../lib/money.js'
import { spendShare, spendTimes } from './spendText.js'

/**
 * The biggest spend, called out: "Chai · ₹900 · 30 times · 35% of December".
 * `period` names what the share is of ("December", "all your spending").
 */
export function BiggestBurn({ spend, currency, period, className }) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-3 dark:border-orange-400/25 dark:bg-orange-400/10',
        className,
      )}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-orange-500 text-white dark:bg-orange-400 dark:text-orange-950">
        <Flame size={18} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[11.5px] font-medium tracking-wide text-orange-800 uppercase dark:text-orange-200">Biggest burn</p>
        <p className="text-[15px] leading-6 font-semibold break-words text-ink">
          {spend.title} · <span className="tabular">{formatMoney(spend.total, currency)}</span>
        </p>
        <p className="text-[12.5px] text-ink-muted">
          {spendTimes(spend.count)} · {spendShare(spend.share)} of {period}
        </p>
      </div>
    </div>
  )
}
