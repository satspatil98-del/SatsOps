import { useId, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { formatMoney } from '../../lib/money.js'
import { isBought, itemCost, validateShoppingInput } from '../../lib/shopping.js'
import { useAppActions, useCurrency, useToday } from '../../state/hooks.js'
import { Button } from '../ui/Button.jsx'
import { Dialog, DialogBody, DialogFooter } from '../ui/Dialog.jsx'
import { Field, TextArea, TextInput } from '../ui/FormControls.jsx'
import { ShoppingPriorityPicker } from './ShoppingPriorityPicker.jsx'

/**
 * Add or edit a Cart Compass item. Pass `item` to edit; `defaults` pre-fills a
 * new one (for example the priority of the section it was added from).
 */
export function ShoppingItemDialog({ isOpen, onClose, item = null, defaults = {} }) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={item ? 'Edit item' : 'Add to Cart Compass'}
      description={item ? null : 'Give it a priority, so you know what to buy first and what it will cost.'}
    >
      <ShoppingItemForm key={item?.id ?? 'new'} item={item} defaults={defaults} onClose={onClose} />
    </Dialog>
  )
}

function ShoppingItemForm({ item, defaults, onClose }) {
  const today = useToday()
  const currency = useCurrency()
  const { addShoppingItem, editShoppingItem, removeShoppingItem } = useAppActions()
  const formId = useId()
  const fieldId = (name) => `${formId}-${name}`
  const wasBought = item ? isBought(item) : false

  const [form, setForm] = useState(() => ({
    title: item?.title ?? defaults.title ?? '',
    price: item ? String(item.price) : (defaults.price ?? ''),
    quantity: String(item?.quantity ?? defaults.quantity ?? 1),
    priority: item?.priority ?? defaults.priority ?? 'high',
    needBy: item?.needBy ?? '',
    note: item?.note ?? '',
    ...(wasBought ? { boughtOn: item.boughtOn } : {}),
  }))
  const [errors, setErrors] = useState({})
  const [isSaving, setIsSaving] = useState(false)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)

  const update = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))
  const preview = validateShoppingInput(form, { today })
  const total = preview.errors.price || preview.errors.quantity ? null : itemCost(preview.values)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setErrors(preview.errors)
    if (!preview.isValid) {
      document.getElementById(fieldId(Object.keys(preview.errors)[0]))?.focus()
      return
    }
    setIsSaving(true)
    const saved = item ? await editShoppingItem(item.id, preview.values) : await addShoppingItem(preview.values)
    setIsSaving(false)
    if (saved) onClose()
  }

  const handleDelete = async () => {
    setIsSaving(true)
    const deleted = await removeShoppingItem(item.id)
    setIsSaving(false)
    if (deleted) onClose()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="space-y-4">
        <Field label="Item" htmlFor={fieldId('title')} error={errors.title}>
          <TextInput
            id={fieldId('title')}
            value={form.title}
            onChange={update('title')}
            error={errors.title}
            placeholder="e.g. Formal shoes for interviews"
            autoFocus
            maxLength={150}
          />
        </Field>

        <div>
          <p id={fieldId('priority-label')} className="mb-1.5 text-[13px] font-medium text-ink">
            Priority
          </p>
          <ShoppingPriorityPicker
            value={form.priority}
            onChange={(priority) => setForm((current) => ({ ...current, priority }))}
            labelledBy={fieldId('priority-label')}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Price (each)" htmlFor={fieldId('price')} error={errors.price} hint="Your best guess is fine.">
            <TextInput
              id={fieldId('price')}
              value={form.price}
              onChange={update('price')}
              error={errors.price}
              hint="Your best guess is fine."
              inputMode="decimal"
              placeholder="0"
              autoComplete="off"
            />
          </Field>
          <Field label="Quantity" htmlFor={fieldId('quantity')} error={errors.quantity}>
            <TextInput
              id={fieldId('quantity')}
              type="number"
              min={1}
              max={999}
              step={1}
              value={form.quantity}
              onChange={update('quantity')}
              error={errors.quantity}
              inputMode="numeric"
            />
          </Field>
        </div>

        <p className="flex items-baseline justify-between rounded-lg bg-surface-muted px-3.5 py-2.5 text-[13px] text-ink-muted" aria-live="polite">
          <span>Total for this item</span>
          <span className="text-base font-semibold text-ink tabular">{total === null ? '—' : formatMoney(total, currency)}</span>
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Need it by" htmlFor={fieldId('needBy')} error={errors.needBy} optional>
            <TextInput id={fieldId('needBy')} type="date" value={form.needBy} onChange={update('needBy')} error={errors.needBy} />
          </Field>
          {wasBought && (
            <Field label="Bought on" htmlFor={fieldId('boughtOn')} error={errors.boughtOn}>
              <TextInput id={fieldId('boughtOn')} type="date" max={today} value={form.boughtOn} onChange={update('boughtOn')} error={errors.boughtOn} />
            </Field>
          )}
        </div>

        <Field label="Note" htmlFor={fieldId('note')} error={errors.note} optional>
          <TextArea id={fieldId('note')} value={form.note} onChange={update('note')} error={errors.note} placeholder="Size, colour, shop or link" rows={2} />
        </Field>

        {isConfirmingDelete && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            Delete “{item.title}” permanently?{wasBought && ' It will also leave Shopped.'}
          </div>
        )}
      </DialogBody>

      <DialogFooter className={item ? 'justify-between' : undefined}>
        {item &&
          (isConfirmingDelete ? (
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setIsConfirmingDelete(false)} disabled={isSaving}>
                Keep item
              </Button>
              <Button variant="danger" icon={Trash2} onClick={handleDelete} disabled={isSaving}>
                Delete item
              </Button>
            </div>
          ) : (
            <Button variant="ghost" icon={Trash2} onClick={() => setIsConfirmingDelete(true)} className="text-rose-600 hover:text-rose-700 dark:text-rose-400">
              Delete
            </Button>
          ))}
        {!isConfirmingDelete && (
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {item ? 'Save changes' : 'Add item'}
            </Button>
          </div>
        )}
      </DialogFooter>
    </form>
  )
}
