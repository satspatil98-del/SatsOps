import { History } from 'lucide-react'
import { ExpenseRow } from '../../../components/expenses/ExpenseRow.jsx'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { formatLongDate, formatRelativeDay } from '../../../lib/dates.js'
import { formatMoney } from '../../../lib/money.js'

/** 'Today', 'Yesterday', otherwise 'Wednesday, 9 December'. */
function dayLabel(date, today) {
  const relative = formatRelativeDay(date, today)
  return relative === 'Today' || relative === 'Yesterday' ? relative : formatLongDate(date)
}

/** The month's spends day by day, newest first, with each day's total. */
export function SpendHistory({ days, today, currency, periodLabel, onEdit, className }) {
  return (
    <Card aria-labelledby="spend-history-title" className={className}>
      <CardHeader icon={History} title="Day by day" titleId="spend-history-title" meta={periodLabel} />
      {days.length === 0 ? (
        <EmptyState
          icon={History}
          title={`No spends in ${periodLabel}`}
          description="Note one above, like “chai 25”, and it shows up here under its day."
          className="pt-4 pb-8"
        />
      ) : (
        <div className="divide-y divide-line border-t border-line">
          {days.map((day) => (
            <div key={day.date} className="px-3 pt-2.5 pb-1.5">
              <h3 className="flex items-baseline justify-between gap-3 px-2 text-[12.5px] font-medium text-ink-subtle">
                <span>{dayLabel(day.date, today)}</span>
                <span className="tabular">{formatMoney(day.total, currency)}</span>
              </h3>
              <ul className="mt-0.5">
                {day.items.map((expense) => (
                  <ExpenseRow key={expense.id} expense={expense} currency={currency} onEdit={onEdit} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
