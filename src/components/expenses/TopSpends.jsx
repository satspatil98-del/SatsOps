import { cn } from '../../lib/cn.js'
import { formatMoney } from '../../lib/money.js'
import { spendTimes } from './spendText.js'

/**
 * The Top 10: spends added up by name, biggest first, each with a bar against
 * the biggest. The first is marked as the biggest burn.
 */
export function TopSpends({ spends, currency, className }) {
  const top = spends[0]?.total || 1
  return (
    <ol className={cn('space-y-3', className)}>
      {spends.map((spend, index) => (
        <li key={spend.key}>
          <div className="flex items-baseline gap-3 text-sm">
            <span className={cn('w-5 shrink-0 text-right text-[12.5px] font-semibold tabular', index === 0 ? 'text-orange-600 dark:text-orange-300' : 'text-ink-subtle')}>
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium text-ink" title={spend.title}>
              {spend.title}
            </span>
            <span className="shrink-0 text-[12px] text-ink-subtle">{spendTimes(spend.count)}</span>
            <span className="shrink-0 font-semibold text-ink tabular">{formatMoney(spend.total, currency)}</span>
          </div>
          <div className="mt-1.5 ml-8 h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
            <div
              className={cn('h-full rounded-full', index === 0 ? 'bg-orange-500 dark:bg-orange-400' : 'bg-orange-300 dark:bg-orange-400/45')}
              style={{ width: `${Math.max((spend.total / top) * 100, 2)}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  )
}
