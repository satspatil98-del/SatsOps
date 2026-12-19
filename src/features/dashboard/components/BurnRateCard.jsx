import { useMemo, useState } from 'react'
import { Flame } from 'lucide-react'
import { ExpenseDialog } from '../../../components/expenses/ExpenseDialog.jsx'
import { ExpenseRow } from '../../../components/expenses/ExpenseRow.jsx'
import { QuickExpenseForm } from '../../../components/expenses/QuickExpenseForm.jsx'
import { SpendTotals } from '../../../components/expenses/SpendTotals.jsx'
import { BiggestBurn } from '../../../components/expenses/BiggestBurn.jsx'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { CardLink } from '../../../components/ui/CardLink.jsx'
import { cn } from '../../../lib/cn.js'
import { formatRelativeDay } from '../../../lib/dates.js'
import { getTopSpends, isInMonth, sortExpenses, summariseSpending, toMonthKey } from '../../../lib/expenses.js'
import { useCurrency, useExpenses, useToday } from '../../../state/hooks.js'

/** How many of the latest spends the card lists. */
const LATEST_LIMIT = 3

/**
 * Burn Rate on the dashboard: today's and this month's spending, a line to note
 * a spend ("chai 25"), this month's biggest burn and the latest few spends.
 */
export function BurnRateCard({ className }) {
  const today = useToday()
  const currency = useCurrency()
  const expenses = useExpenses()
  const [editing, setEditing] = useState(null)

  const summary = useMemo(() => summariseSpending(expenses, today), [expenses, today])
  const biggest = useMemo(() => getTopSpends(expenses.filter((expense) => isInMonth(expense, toMonthKey(today))), 1)[0], [expenses, today])
  const latest = useMemo(() => sortExpenses(expenses).slice(0, LATEST_LIMIT), [expenses])

  return (
    // A container: where the card is wide (the desktop dashboard), the latest spends sit beside the rest.
    <Card aria-labelledby="burn-rate-title" className={cn('@container flex flex-col', className)}>
      <CardHeader
        icon={Flame}
        title="Burn Rate"
        titleId="burn-rate-title"
        meta={summary.monthCount ? `${summary.monthCount} this month` : null}
        action={<CardLink to="/expenses">Open</CardLink>}
      />
      <div className="flex flex-1 flex-col @2xl:grid @2xl:grid-cols-2 @2xl:items-start @2xl:gap-8 @2xl:px-5 @2xl:pb-5">
        <div className="space-y-4 px-5 pb-4 @2xl:p-0">
          <SpendTotals
            currency={currency}
            totals={[
              { label: 'Today', amount: summary.today },
              { label: 'This month', amount: summary.month },
            ]}
          />
          <QuickExpenseForm />
          {biggest && <BiggestBurn spend={biggest} currency={currency} period="this month" />}
        </div>
        {latest.length > 0 && (
          <div className="flex-1 border-t border-line px-3 pt-2.5 pb-1.5 @2xl:-mx-2 @2xl:border-t-0 @2xl:p-0">
            <h3 className="px-2 text-[11.5px] font-medium tracking-wide text-ink-subtle uppercase">Latest</h3>
            <ul>
              {latest.map((expense) => (
                <ExpenseRow key={expense.id} expense={expense} currency={currency} onEdit={setEditing} meta={formatRelativeDay(expense.spentOn, today)} />
              ))}
            </ul>
          </div>
        )}
      </div>
      <ExpenseDialog isOpen={editing !== null} onClose={() => setEditing(null)} expense={editing} />
    </Card>
  )
}
