import { useId, useState } from 'react'
import { Plus } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { parseQuickExpense, QUICK_EXPENSE_EXAMPLE } from '../../lib/expenses.js'
import { formatMoney } from '../../lib/money.js'
import { useAppActions, useCurrency, useToday } from '../../state/hooks.js'
import { Button } from '../ui/Button.jsx'
import { Field, TextInput } from '../ui/FormControls.jsx'

const HELP = `Type what it was and how much, like “${QUICK_EXPENSE_EXAMPLE}”, then press Enter.`

/**
 * One line to note a spend: "chai 25" and Enter saves it for today. While
 * typing it shows what it will save; on Enter it says what is missing instead.
 */
export function QuickExpenseForm({ className }) {
  const today = useToday()
  const currency = useCurrency()
  const { addExpense } = useAppActions()
  const id = useId()
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const [isSaving, setIsSaving] = useState(false)

  const { values } = parseQuickExpense(text, { today })
  const hint = values ? `Saves ${values.title} · ${formatMoney(values.amount, currency)} for today.` : HELP

  const handleSubmit = async (event) => {
    event.preventDefault()
    const parsed = parseQuickExpense(text, { today })
    if (!parsed.values) {
      setError(parsed.error)
      return
    }
    setIsSaving(true)
    const saved = await addExpense(parsed.values)
    setIsSaving(false)
    if (saved) setText('')
  }

  return (
    <form onSubmit={handleSubmit} noValidate className={cn('min-w-0', className)}>
      <Field label="Note a spend" htmlFor={id} error={error} hint={hint}>
        <div className="flex gap-2">
          <TextInput
            id={id}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setError(null)
            }}
            error={error}
            hint={hint}
            placeholder={`e.g. ${QUICK_EXPENSE_EXAMPLE}`}
            autoComplete="off"
            enterKeyHint="done"
            maxLength={120}
            className="min-w-0 flex-1"
          />
          <Button type="submit" variant="primary" icon={Plus} disabled={isSaving} className="h-10 shrink-0">
            Add
          </Button>
        </div>
      </Field>
    </form>
  )
}
