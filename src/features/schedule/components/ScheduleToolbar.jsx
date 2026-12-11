import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '../../../components/ui/Button.jsx'
import { IconButton } from '../../../components/ui/IconButton.jsx'
import { SegmentedControl } from '../../../components/ui/SegmentedControl.jsx'
import { CALENDAR_VIEWS, formatRangeLabel } from '../../../lib/calendar.js'

const VIEW_OPTIONS = CALENDAR_VIEWS.map(({ value, label }) => ({ value, label }))

/** Today, previous and next, the visible range and the Day / Week / Month switch. */
export function ScheduleToolbar({ view, date, isShowingToday, onToday, onStep, onViewChange }) {
  const unit = view === 'month' ? 'month' : view
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex items-center gap-1">
        <Button
          size="sm"
          onClick={onToday}
          disabled={isShowingToday}
          aria-keyshortcuts="T"
          title="Go to today (T)"
          className="h-10 md:h-8"
        >
          Today
        </Button>
        <IconButton icon={ChevronLeft} label={`Previous ${unit}`} title={`Previous ${unit} (←)`} aria-keyshortcuts="ArrowLeft" onClick={() => onStep(-1)} />
        <IconButton icon={ChevronRight} label={`Next ${unit}`} title={`Next ${unit} (→)`} aria-keyshortcuts="ArrowRight" onClick={() => onStep(1)} />
      </div>
      <h2
        aria-live="polite"
        className="order-first basis-full text-[17px] font-semibold tracking-tight text-ink tabular md:order-none md:basis-auto"
      >
        {formatRangeLabel(view, date)}
      </h2>
      <SegmentedControl className="ml-auto" label="Calendar view" options={VIEW_OPTIONS} value={view} onChange={onViewChange} />
    </div>
  )
}
