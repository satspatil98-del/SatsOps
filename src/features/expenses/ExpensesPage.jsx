import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Plus } from 'lucide-react'
import { ExpenseDialog } from '../../components/expenses/ExpenseDialog.jsx'
import { QuickExpenseForm } from '../../components/expenses/QuickExpenseForm.jsx'
import { SpendTotals } from '../../components/expenses/SpendTotals.jsx'
import { PageHeader } from '../../components/layout/PageHeader.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { usePageTitle } from '../../hooks/usePageTitle.js'
import { formatMonth } from '../../lib/dates.js'
import {
  getFirstExpenseMonth,
  getTopSpends,
  groupExpensesByDay,
  isInMonth,
  isMonthKey,
  shiftMonth,
  sumExpenses,
  summariseSpending,
  toMonthKey,
} from '../../lib/expenses.js'
import { useCurrency, useExpenses, useToday } from '../../state/hooks.js'
import { MonthSwitcher } from './components/MonthSwitcher.jsx'
import { SpendHistory } from './components/SpendHistory.jsx'
import { TopSpendsCard } from './components/TopSpendsCard.jsx'

/**
 * Burn Rate: note what you spend in one line ("chai 25"), see today's, the
 * week's and the month's totals, the Top 10 spends by name, and every spend
 * day by day. The month shown (`?month=2026-11`) and the Top 10's scope
 * (`?top=all`) are kept in the URL.
 */
export function ExpensesPage() {
  usePageTitle('Burn Rate')
  const today = useToday()
  const currency = useCurrency()
  const expenses = useExpenses()
  const [searchParams, setSearchParams] = useSearchParams()
  const [dialog, setDialog] = useState(null) // { expense } while open; expense is null when adding

  const currentMonth = toMonthKey(today)
  const monthParam = searchParams.get('month')
  const month = isMonthKey(monthParam) && monthParam < currentMonth ? monthParam : currentMonth
  const scope = searchParams.get('top') === 'all' ? 'all' : 'month'
  const firstMonth = getFirstExpenseMonth(expenses) ?? currentMonth

  const summary = useMemo(() => summariseSpending(expenses, today), [expenses, today])
  const monthExpenses = useMemo(() => expenses.filter((expense) => isInMonth(expense, month)), [expenses, month])
  const topSpends = useMemo(() => getTopSpends(scope === 'all' ? expenses : monthExpenses), [scope, expenses, monthExpenses])
  const days = useMemo(() => groupExpensesByDay(monthExpenses), [monthExpenses])
  const periodLabel = formatMonth(month)

  const setParam = (name, value) =>
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current)
        if (value === null) params.delete(name)
        else params.set(name, value)
        return params
      },
      { replace: true, preventScrollReset: true },
    )

  const handleMonthChange = (step) => {
    const next = shiftMonth(month, step)
    setParam('month', next >= currentMonth ? null : next)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Burn Rate"
        description="Note what you spend in one line, like “chai 25”, and see where your money goes."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setDialog({ expense: null })}>
            Add spend
          </Button>
        }
      />

      <Card className="grid gap-4 p-5 lg:grid-cols-2 lg:items-start lg:gap-6">
        <QuickExpenseForm />
        <SpendTotals
          currency={currency}
          totals={[
            { label: 'Today', amount: summary.today },
            { label: 'Last 7 days', amount: summary.week },
            { label: 'This month', amount: summary.month },
          ]}
        />
      </Card>

      <MonthSwitcher
        month={month}
        total={sumExpenses(monthExpenses)}
        count={monthExpenses.length}
        currency={currency}
        canGoBack={month > firstMonth}
        canGoForward={month < currentMonth}
        onChange={handleMonthChange}
      />

      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        <TopSpendsCard
          spends={topSpends}
          currency={currency}
          scope={scope}
          onScopeChange={(next) => setParam('top', next === 'all' ? 'all' : null)}
          periodLabel={periodLabel}
          className="lg:order-last lg:col-span-5"
        />
        <SpendHistory
          days={days}
          today={today}
          currency={currency}
          periodLabel={periodLabel}
          onEdit={(expense) => setDialog({ expense })}
          className="lg:col-span-7"
        />
      </div>

      <ExpenseDialog isOpen={dialog !== null} onClose={() => setDialog(null)} expense={dialog?.expense} />
    </div>
  )
}
