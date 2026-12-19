import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Plus } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader.jsx'
import { ShoppingItemDialog } from '../../components/shopping/ShoppingItemDialog.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx'
import { SegmentedControl } from '../../components/ui/SegmentedControl.jsx'
import { usePageTitle } from '../../hooks/usePageTitle.js'
import { isBought, isShoppingView, summariseShopping } from '../../lib/shopping.js'
import { useAppActions, useCurrency, useShoppingItems, useToday } from '../../state/hooks.js'
import { ShoppedView } from './components/ShoppedView.jsx'
import { ToBuyView } from './components/ToBuyView.jsx'

/**
 * Cart Compass: what to buy, in High, Medium and Low priority, with what each
 * priority and the whole list will cost. Ticked items stay for a week under
 * "Bought this week", and for good under Shopped with the date they were bought.
 */
export function ShoppingPage() {
  usePageTitle('Cart Compass')
  const today = useToday()
  const currency = useCurrency()
  const items = useShoppingItems()
  const { toggleShoppingBought, removeShoppingItem } = useAppActions()
  const [searchParams, setSearchParams] = useSearchParams()
  const [dialog, setDialog] = useState(null) // { item, defaults }
  const [deleting, setDeleting] = useState(null)

  const viewParam = searchParams.get('view')
  const view = isShoppingView(viewParam) ? viewParam : 'list'
  const summary = useMemo(() => summariseShopping(items, today), [items, today])
  const shoppedCount = useMemo(() => items.filter(isBought).length, [items])

  const actions = {
    onAdd: (defaults = {}) => setDialog({ item: null, defaults }),
    onEdit: (item) => setDialog({ item, defaults: {} }),
    onDelete: setDeleting,
    onToggle: (itemId) => toggleShoppingBought(itemId, today),
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cart Compass"
        description="Everything you plan to buy, by priority, and what it will cost. Buy the High ones first."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => actions.onAdd()}>
            Add item
          </Button>
        }
      />

      <SegmentedControl
        label="Show"
        options={[
          { value: 'list', label: `To buy · ${summary.count}` },
          { value: 'shopped', label: `Shopped · ${shoppedCount}` },
        ]}
        value={view}
        onChange={(next) => setSearchParams(next === 'list' ? {} : { view: next }, { replace: true })}
      />

      {view === 'list' ? (
        <ToBuyView summary={summary} hasItems={items.length > 0} today={today} currency={currency} {...actions} />
      ) : (
        <ShoppedView items={items} today={today} currency={currency} {...actions} />
      )}

      <ShoppingItemDialog isOpen={dialog !== null} onClose={() => setDialog(null)} item={dialog?.item} defaults={dialog?.defaults} />
      <ConfirmDialog
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this item?"
        message={deleting ? `“${deleting.title}” will be deleted${isBought(deleting) ? ', and it will leave Shopped' : ''}.` : ''}
        confirmLabel="Delete item"
        onConfirm={() => removeShoppingItem(deleting.id)}
      />
    </div>
  )
}
