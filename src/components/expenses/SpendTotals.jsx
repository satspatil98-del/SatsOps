import { cn } from '../../lib/cn.js'
import { formatMoney } from '../../lib/money.js'

/** A row of totals: [{ label: 'Today', amount: 145 }, …]. */
export function SpendTotals({ totals, currency, className }) {
  return (
    <dl className={cn('grid gap-2', totals.length === 3 ? 'grid-cols-3' : 'grid-cols-2', className)}>
      {totals.map(({ label, amount }) => (
        <div key={label} className="min-w-0 rounded-lg bg-surface-muted/70 px-3 py-2.5">
          <dt className="truncate text-[11.5px] text-ink-subtle">{label}</dt>
          <dd className="truncate text-[17px] leading-6 font-semibold tracking-tight text-ink tabular">{formatMoney(amount, currency)}</dd>
        </div>
      ))}
    </dl>
  )
}
