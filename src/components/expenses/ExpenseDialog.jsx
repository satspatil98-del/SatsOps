import { useId, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { currencySymbol } from '../../lib/money.js'
import { validateExpenseInput } from '../../lib/expenses.js'
import { useAppActions, useCurrency, useToday } from '../../state/hooks.js'
import { Button } from '../ui/Button.jsx'
import { Dialog, DialogBody, DialogFooter } from '../ui/Dialog.jsx'
import { Field, TextArea, TextInput } from '../ui/FormControls.jsx'

/** Add a spend with a date and note, or edit or delete one. Pass `expense` to edit. */
export function ExpenseDialog({ isOpen, onClose, expense = null }) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={expense ? 'Edit spend' : 'Add a spend'}
      description={expense ? null : 'Spends with the same name add up together in your Top 10.'}
    >
      <ExpenseForm key={expense?.id ?? 'new'} expense={expense} onClose={onClose} />
    </Dialog>
  )
}

function ExpenseForm({ expense, onClose }) {
  const today = useToday()
  const currency = useCurrency()
  const { addExpense, editExpense, removeExpense } = useAppActions()
  const formId = useId()
  const fieldId = (name) => `${formId}-${name}`

  const [form, setForm] = useState(() => ({
    title: expense?.title ?? '',
    amount: expense ? String(expense.amount) : '',
    spentOn: expense?.spentOn ?? today,
    note: expense?.note ?? '',
  }))
  const [errors, setErrors] = useState({})
  const [isSaving, setIsSaving] = useState(false)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)

  const update = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    const { values, errors: found, isValid } = validateExpenseInput(form, { today })
    setErrors(found)
    if (!isValid) {
      document.getElementById(fieldId(Object.keys(found)[0]))?.focus()
      return
    }
    setIsSaving(true)
    const saved = expense ? await editExpense(expense.id, values) : await addExpense(values)
    setIsSaving(false)
    if (saved) onClose()
  }

  const handleDelete = async () => {
    setIsSaving(true)
    const deleted = await removeExpense(expense.id)
    setIsSaving(false)
    if (deleted) onClose()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="space-y-4">
        <Field label="What was it?" htmlFor={fieldId('title')} error={errors.title}>
          <TextInput
            id={fieldId('title')}
            value={form.title}
            onChange={update('title')}
            error={errors.title}
            placeholder="e.g. Chai"
            autoFocus
            autoComplete="off"
            maxLength={100}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label={`Amount (${currencySymbol(currency)})`} htmlFor={fieldId('amount')} error={errors.amount}>
            <TextInput
              id={fieldId('amount')}
              value={form.amount}
              onChange={update('amount')}
              error={errors.amount}
              inputMode="decimal"
              placeholder="0"
              autoComplete="off"
            />
          </Field>
          <Field label="Day" htmlFor={fieldId('spentOn')} error={errors.spentOn}>
            <TextInput id={fieldId('spentOn')} type="date" max={today} value={form.spentOn} onChange={update('spentOn')} error={errors.spentOn} />
          </Field>
        </div>

        <Field label="Note" htmlFor={fieldId('note')} error={errors.note} optional>
          <TextArea id={fieldId('note')} value={form.note} onChange={update('note')} error={errors.note} placeholder="Where, or who with" rows={2} />
        </Field>

        {isConfirmingDelete && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            Delete “{expense.title}” permanently? It will leave your totals and Top 10.
          </div>
        )}
      </DialogBody>

      <DialogFooter className={expense ? 'justify-between' : undefined}>
        {expense &&
          (isConfirmingDelete ? (
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setIsConfirmingDelete(false)} disabled={isSaving}>
                Keep it
              </Button>
              <Button variant="danger" icon={Trash2} onClick={handleDelete} disabled={isSaving}>
                Delete spend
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
              {expense ? 'Save changes' : 'Add spend'}
            </Button>
          </div>
        )}
      </DialogFooter>
    </form>
  )
}
