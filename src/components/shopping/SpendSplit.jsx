import { cn } from '../../lib/cn.js'
import { formatMoney } from '../../lib/money.js'
import { SHOPPING_PRIORITY_STYLES } from './shoppingStyles.js'

const itemCount = (count) => `${count} ${count === 1 ? 'item' : 'items'}`

/**
 * How the money to spend splits across High, Medium and Low: one thin bar in
 * three colours, then each priority with its items and total.
 * @param {{ sections: Array<{ key: string, label: string, count: number, total: number }>, total: number, currency: string }} props
 */
export function SpendSplit({ sections, total, currency, className }) {
  const description = sections.map((section) => `${section.label} ${formatMoney(section.total, currency)}`).join(', ')
  return (
    <div className={className}>
      <div role="img" aria-label={`Split by priority: ${description}`} className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-surface-muted">
        {total > 0 &&
          sections
            .filter((section) => section.total > 0)
            .map((section) => (
              <span
                key={section.key}
                className={cn('h-full rounded-full motion-safe:transition-[width] motion-safe:duration-200', SHOPPING_PRIORITY_STYLES[section.key].dot)}
                style={{ width: `${(section.total / total) * 100}%` }}
              />
            ))}
      </div>
      <ul className="mt-3 space-y-1.5">
        {sections.map((section) => (
          <li key={section.key} className="flex items-center gap-2.5 text-[13px]">
            <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', SHOPPING_PRIORITY_STYLES[section.key].dot)} />
            <span className="font-medium text-ink">{section.label}</span>
            <span className="text-ink-subtle">{itemCount(section.count)}</span>
            <span className="ml-auto font-semibold text-ink tabular">{formatMoney(section.total, currency)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
