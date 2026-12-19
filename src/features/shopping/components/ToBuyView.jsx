import { Plus, ShoppingBag, ShoppingCart } from 'lucide-react'
import { ShoppingItemRow } from '../../../components/shopping/ShoppingItemRow.jsx'
import { SHOPPING_PRIORITY_STYLES } from '../../../components/shopping/shoppingStyles.js'
import { SpendSplit } from '../../../components/shopping/SpendSplit.jsx'
import { Button } from '../../../components/ui/Button.jsx'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { cn } from '../../../lib/cn.js'
import { formatMoney } from '../../../lib/money.js'
import { RECENT_PURCHASE_DAYS } from '../../../lib/shopping.js'

const itemCount = (count) => `${count} ${count === 1 ? 'item' : 'items'}`

/** The grand total, and how it splits across the three priorities. */
function TotalCard({ summary, currency }) {
  return (
    <Card aria-labelledby="cart-total-title" className="grid gap-5 p-5 sm:grid-cols-2 sm:items-center sm:gap-8">
      <div>
        <h2 id="cart-total-title" className="text-[13px] font-medium text-ink-muted">
          You plan to spend
        </h2>
        <p className="mt-1 text-3xl font-semibold tracking-tight text-ink tabular">{formatMoney(summary.total, currency)}</p>
        <p className="mt-1 text-[13px] text-ink-subtle">
          {summary.count ? `${itemCount(summary.count)} to buy` : 'Nothing left to buy'}
        </p>
      </div>
      <SpendSplit sections={summary.sections} total={summary.total} currency={currency} />
    </Card>
  )
}

/** One priority: its items in buying order, with their total. */
function PrioritySection({ section, today, currency, onAdd, onEdit, onDelete, onToggle }) {
  const titleId = `cart-${section.key}-title`
  return (
    <Card aria-labelledby={titleId} className="flex flex-col">
      <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-2">
        <div className="min-w-0">
          <h2 id={titleId} className="flex items-center gap-2 text-sm font-semibold text-ink">
            <span aria-hidden="true" className={cn('size-2.5 rounded-full', SHOPPING_PRIORITY_STYLES[section.key].dot)} />
            {section.label}
            <span className="font-normal text-ink-subtle">· {itemCount(section.count)}</span>
          </h2>
          <p className="mt-0.5 text-[12.5px] text-ink-subtle">{section.hint}</p>
        </div>
        <p className="text-right">
          <span className="block text-base font-semibold text-ink tabular">{formatMoney(section.total, currency)}</span>
          <span className="block text-[11.5px] text-ink-subtle">{section.label} total</span>
        </p>
      </header>
      {section.items.length ? (
        <ul className="flex-1 px-3 pb-1">
          {section.items.map((item) => (
            <ShoppingItemRow key={item.id} item={item} today={today} currency={currency} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} />
          ))}
        </ul>
      ) : (
        <p className="flex-1 px-5 py-3 text-[13px] text-ink-subtle">Nothing here yet.</p>
      )}
      <div className="border-t border-line px-3 py-2">
        <Button variant="ghost" size="sm" icon={Plus} onClick={() => onAdd({ priority: section.key })}>
          Add to {section.label}
        </Button>
      </div>
    </Card>
  )
}

/** The "To buy" view: total, the three priorities, then what was bought this week. */
export function ToBuyView({ summary, hasItems, today, currency, onAdd, onEdit, onDelete, onToggle }) {
  if (!hasItems) {
    return (
      <Card>
        <EmptyState
          icon={ShoppingCart}
          title="Plan your shopping by priority"
          description="Add what you need, mark it High, Medium or Low, and see what each will cost before you spend."
        >
          <Button variant="primary" icon={Plus} className="mt-4" onClick={() => onAdd()}>
            Add your first item
          </Button>
        </EmptyState>
      </Card>
    )
  }

  const { recent } = summary
  return (
    <div className="space-y-4 lg:space-y-5">
      <TotalCard summary={summary} currency={currency} />
      <div className="grid grid-cols-1 gap-4 lg:gap-5 xl:grid-cols-3">
        {summary.sections.map((section) => (
          <PrioritySection
            key={section.key}
            section={section}
            today={today}
            currency={currency}
            onAdd={onAdd}
            onEdit={onEdit}
            onDelete={onDelete}
            onToggle={onToggle}
          />
        ))}
      </div>
      {recent.count > 0 && (
        <Card aria-labelledby="cart-recent-title">
          <CardHeader
            icon={ShoppingBag}
            title="Bought this week"
            titleId="cart-recent-title"
            meta={`${itemCount(recent.count)} · ${formatMoney(recent.total, currency)}`}
          />
          <p className="-mt-1 px-5 pb-1 text-[12.5px] text-ink-subtle">
            Untick to put an item back. After {RECENT_PURCHASE_DAYS} days they leave this list; you’ll still find them under Shopped.
          </p>
          <ul className="px-3 pb-2">
            {recent.items.map((item) => (
              <ShoppingItemRow
                key={item.id}
                item={item}
                today={today}
                currency={currency}
                onToggle={onToggle}
                onEdit={onEdit}
                onDelete={onDelete}
                showBoughtDate
              />
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
