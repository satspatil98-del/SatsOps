import { Pencil, StickyNote } from 'lucide-react'
import { formatMoney } from '../../lib/money.js'

/**
 * One Burn Rate entry: what it was, its note, and the amount at the right edge.
 * The name and the pencil open it for editing. `meta` adds a line (such as the day).
 */
export function ExpenseRow({ expense, currency, onEdit, meta }) {
  return (
    <li className="group flex items-start gap-3 rounded-lg px-2 py-2 transition-colors duration-150 hover:bg-surface-hover">
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onEdit(expense)}
          className="block max-w-full text-left text-sm leading-6 break-words text-ink transition-colors duration-200 hover:text-brand-700 dark:hover:text-brand-300"
        >
          {expense.title}
        </button>
        {(meta || expense.note) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-ink-subtle">
            {meta && <span>{meta}</span>}
            {expense.note && (
              <span className="inline-flex min-w-0 items-center gap-1" title={expense.note}>
                <StickyNote size={12} aria-hidden="true" className="shrink-0" />
                <span className="max-w-48 truncate">{expense.note}</span>
              </span>
            )}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-start gap-1">
        <button
          type="button"
          onClick={() => onEdit(expense)}
          aria-label={`Edit “${expense.title}”`}
          className="-my-0.5 grid size-8 place-items-center rounded-md text-ink-subtle transition-opacity duration-150 hover:bg-surface hover:text-ink [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
        >
          <Pencil size={14} aria-hidden="true" />
        </button>
        <span className="pt-0.5 text-sm font-semibold whitespace-nowrap text-ink tabular">{formatMoney(expense.amount, currency)}</span>
      </div>
    </li>
  )
}
