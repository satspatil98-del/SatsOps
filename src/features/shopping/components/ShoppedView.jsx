import { useMemo, useState } from 'react'
import { Search, ShoppingBag } from 'lucide-react'
import { ShoppingItemRow } from '../../../components/shopping/ShoppingItemRow.jsx'
import { Card } from '../../../components/ui/Card.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { INPUT_CLASSES } from '../../../components/ui/formStyles.js'
import { cn } from '../../../lib/cn.js'
import { formatMoney } from '../../../lib/money.js'
import { groupPurchasesByMonth, isBought } from '../../../lib/shopping.js'

const itemCount = (count) => `${count} ${count === 1 ? 'item' : 'items'}`

/** Everything bought, month by month, with the date each item was bought and what each month cost. */
export function ShoppedView({ items, today, currency, onEdit, onDelete, onToggle }) {
  const [query, setQuery] = useState('')
  const hasPurchases = useMemo(() => items.some(isBought), [items])
  const months = useMemo(() => groupPurchasesByMonth(items, query), [items, query])

  if (!hasPurchases) {
    return (
      <Card>
        <EmptyState
          icon={ShoppingBag}
          title="Nothing shopped yet"
          description="Tick items off under To buy. They’ll appear here with the date you bought them, so you can find them later."
        />
      </Card>
    )
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      <div className="relative max-w-sm">
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-subtle" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search shopped items"
          aria-label="Search shopped items"
          className={cn(INPUT_CLASSES, 'h-10 pl-9')}
        />
      </div>

      {months.length === 0 ? (
        <Card>
          <EmptyState icon={Search} title={`No shopped items match “${query.trim()}”`} description="Try another word from the item’s name or note." />
        </Card>
      ) : (
        months.map((month) => (
          <Card key={month.key} aria-labelledby={`shopped-${month.key}`}>
            <header className="flex items-baseline justify-between gap-3 px-5 pt-4 pb-2">
              <h2 id={`shopped-${month.key}`} className="text-sm font-semibold text-ink">
                {month.label}
                <span className="font-normal text-ink-subtle"> · {itemCount(month.count)}</span>
              </h2>
              <p className="text-right text-[13px] text-ink-muted">
                Spent <span className="text-base font-semibold text-ink tabular">{formatMoney(month.total, currency)}</span>
              </p>
            </header>
            <ul className="px-3 pb-2">
              {month.items.map((item) => (
                <ShoppingItemRow
                  key={item.id}
                  item={item}
                  today={today}
                  currency={currency}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onPutBack={onToggle}
                  showBoughtDate
                />
              ))}
            </ul>
          </Card>
        ))
      )}
    </div>
  )
}
