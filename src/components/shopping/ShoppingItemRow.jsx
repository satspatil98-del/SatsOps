import { CalendarClock, Pencil, StickyNote, Trash2, Undo2 } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { formatRelativeDay, formatShortDate } from '../../lib/dates.js'
import { formatMoney } from '../../lib/money.js'
import { getNeedByStatus, isBought, itemCost } from '../../lib/shopping.js'
import { Badge } from '../ui/Badge.jsx'
import { BoughtCheckbox } from './BoughtCheckbox.jsx'

/** 'today', 'tomorrow', 'Mon', '3 days ago', '20 Dec 2026', to follow "Need by". */
function needByDay(dateKey, today) {
  const day = formatRelativeDay(dateKey, today)
  return ['Today', 'Tomorrow', 'Yesterday'].includes(day) ? day.toLowerCase() : day
}

const ACTION_CLASSES = 'grid size-8 place-items-center rounded-md text-ink-subtle hover:bg-surface hover:text-ink'

/**
 * One Cart Compass item: the bought tick, its name, price × quantity, need-by
 * date and total. `onEdit`, `onDelete` and `onPutBack` add row actions (on hover
 * on desktop, always on touch screens). `showBoughtDate` adds when it was bought.
 */
export function ShoppingItemRow({ item, today, currency, onToggle, onEdit, onDelete, onPutBack, showBoughtDate = false }) {
  const bought = isBought(item)
  const needBy = getNeedByStatus(item, today)
  const cost = itemCost(item)

  return (
    <li className="group flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors duration-150 hover:bg-surface-hover">
      {onToggle && (
        <span className="pt-px">
          <BoughtCheckbox
            checked={bought}
            onChange={() => onToggle(item.id)}
            priority={item.priority}
            label={bought ? `Put “${item.title}” back on the list` : `Mark “${item.title}” as bought`}
          />
        </span>
      )}
      <div className="min-w-0 flex-1">
        {onEdit ? (
          <button
            type="button"
            onClick={() => onEdit(item)}
            className={cn(
              'block max-w-full text-left text-sm leading-6 break-words transition-colors duration-200 hover:text-brand-700 dark:hover:text-brand-300',
              bought && onToggle ? 'text-ink-subtle line-through decoration-line-strong' : 'text-ink',
            )}
          >
            {item.title}
          </button>
        ) : (
          <p className={cn('text-sm leading-6 break-words', bought && onToggle ? 'text-ink-subtle line-through decoration-line-strong' : 'text-ink')}>
            {item.title}
          </p>
        )}
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-subtle">
          {item.quantity > 1 && (
            <span className="tabular">
              {item.quantity} × {formatMoney(item.price, currency)}
            </span>
          )}
          {showBoughtDate && bought && <span>Bought {formatShortDate(item.boughtOn)}</span>}
          {item.needBy && !bought && !needBy && (
            <span className="inline-flex items-center gap-1">
              <CalendarClock size={12} aria-hidden="true" />
              Need by {needByDay(item.needBy, today)}
            </span>
          )}
          {needBy && (
            <Badge tone={needBy === 'overdue' ? 'danger' : 'brand'} icon={CalendarClock}>
              {needBy === 'overdue' ? 'Needed' : 'Need by'} {needByDay(item.needBy, today)}
            </Badge>
          )}
          {item.note && (
            <span className="inline-flex min-w-0 items-center gap-1" title={item.note}>
              <StickyNote size={12} aria-hidden="true" className="shrink-0" />
              <span className="max-w-48 truncate">{item.note}</span>
            </span>
          )}
        </div>
      </div>
      {/* The actions come first so every price lines up at the right edge. */}
      <div className="flex shrink-0 items-start gap-1">
        {(onEdit || onDelete || onPutBack) && (
          <div className="-my-1 mr-1 flex gap-0.5 transition-opacity duration-150 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
            {onPutBack && (
              <button type="button" onClick={() => onPutBack(item.id)} aria-label={`Put “${item.title}” back on the list`} title="Put back on the list" className={ACTION_CLASSES}>
                <Undo2 size={14} aria-hidden="true" />
              </button>
            )}
            {onEdit && (
              <button type="button" onClick={() => onEdit(item)} aria-label={`Edit “${item.title}”`} className={ACTION_CLASSES}>
                <Pencil size={14} aria-hidden="true" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(item)}
                aria-label={`Delete “${item.title}”`}
                className={cn(ACTION_CLASSES, 'hover:text-rose-600')}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        <span className={cn('pt-0.5 text-sm font-semibold whitespace-nowrap tabular', bought && onToggle ? 'text-ink-subtle' : 'text-ink')}>
          {formatMoney(cost, currency)}
        </span>
      </div>
    </li>
  )
}
