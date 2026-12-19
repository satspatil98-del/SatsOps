import { ChevronLeft, ChevronRight } from 'lucide-react'
import { IconButton } from '../../../components/ui/IconButton.jsx'
import { formatMonth } from '../../../lib/dates.js'
import { formatMoney } from '../../../lib/money.js'

const DISABLED = 'disabled:pointer-events-none disabled:opacity-35'

/** ‹ December 2026 › with the month's total and number of spends. */
export function MonthSwitcher({ month, total, count, currency, canGoBack, canGoForward, onChange }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div className="flex items-center gap-1">
        <IconButton icon={ChevronLeft} label="Earlier month" onClick={() => onChange(-1)} disabled={!canGoBack} className={DISABLED} />
        <p className="min-w-36 text-center text-base font-semibold text-ink" aria-live="polite">
          {formatMonth(month)}
        </p>
        <IconButton icon={ChevronRight} label="Later month" onClick={() => onChange(1)} disabled={!canGoForward} className={DISABLED} />
      </div>
      <p className="text-sm text-ink-muted">
        <span className="font-semibold text-ink tabular">{formatMoney(total, currency)}</span> spent · {count === 1 ? '1 spend' : `${count} spends`}
      </p>
    </div>
  )
}
