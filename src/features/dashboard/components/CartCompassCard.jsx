import { useMemo, useState } from 'react'
import { Plus, ShoppingCart } from 'lucide-react'
import { ShoppingItemDialog } from '../../../components/shopping/ShoppingItemDialog.jsx'
import { ShoppingItemRow } from '../../../components/shopping/ShoppingItemRow.jsx'
import { SpendSplit } from '../../../components/shopping/SpendSplit.jsx'
import { Button } from '../../../components/ui/Button.jsx'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { CardLink } from '../../../components/ui/CardLink.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { cn } from '../../../lib/cn.js'
import { formatMoney } from '../../../lib/money.js'
import { summariseShopping } from '../../../lib/shopping.js'
import { useAppActions, useCurrency, useShoppingItems, useToday } from '../../../state/hooks.js'

/** How many items "Buy next" shows: the first ones in priority and need-by order. */
const NEXT_LIMIT = 3

/**
 * Cart Compass on the dashboard: what the shopping list will cost, split by
 * priority, and the next few things to buy (tick them off here).
 */
export function CartCompassCard({ className }) {
  const today = useToday()
  const currency = useCurrency()
  const items = useShoppingItems()
  const { toggleShoppingBought } = useAppActions()
  const [isAdding, setIsAdding] = useState(false)
  const summary = useMemo(() => summariseShopping(items, today), [items, today])
  const next = summary.sections.flatMap((section) => section.items).slice(0, NEXT_LIMIT)

  return (
    <Card aria-labelledby="cart-compass-title" className={cn('flex flex-col', className)}>
      <CardHeader
        icon={ShoppingCart}
        title="Cart Compass"
        titleId="cart-compass-title"
        meta={summary.count ? `${summary.count} to buy` : null}
        action={<CardLink to="/shopping">Open</CardLink>}
      />
      {summary.count === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="Nothing on your list"
          description="Add what you need and give it a priority, so the important things get bought first."
          className="py-6"
        >
          <Button variant="secondary" size="sm" icon={Plus} className="mt-3" onClick={() => setIsAdding(true)}>
            Add item
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="px-5 pb-4">
            <p className="text-[12.5px] text-ink-muted">To spend</p>
            <p className="text-2xl font-semibold tracking-tight text-ink tabular">{formatMoney(summary.total, currency)}</p>
            <SpendSplit sections={summary.sections} total={summary.total} currency={currency} className="mt-3" />
          </div>
          <div className="flex-1 border-t border-line px-3 pt-2.5 pb-1">
            <h3 className="px-2 text-[11.5px] font-medium tracking-wide text-ink-subtle uppercase">Buy next</h3>
            <ul>
              {next.map((item) => (
                <ShoppingItemRow key={item.id} item={item} today={today} currency={currency} onToggle={(itemId) => toggleShoppingBought(itemId, today)} />
              ))}
            </ul>
          </div>
          <div className="border-t border-line px-3 py-2">
            <Button variant="ghost" size="sm" icon={Plus} onClick={() => setIsAdding(true)}>
              Add item
            </Button>
          </div>
        </>
      )}
      <ShoppingItemDialog isOpen={isAdding} onClose={() => setIsAdding(false)} />
    </Card>
  )
}
