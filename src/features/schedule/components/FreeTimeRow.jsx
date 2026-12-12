import { Coffee } from 'lucide-react'
import { cn } from '../../../lib/cn.js'
import { formatDuration, formatTime } from '../../../lib/dates.js'
import { FREE_TIME_STYLE } from '../../../components/timetable/calendarStyles.js'

/** A gap between commitments (with a 10-minute buffer either side). */
export function FreeTimeRow({ slot }) {
  return (
    <li className="flex gap-3 py-1">
      <div className="w-[58px] shrink-0 pt-2 text-right text-[11.5px] leading-4 text-ink-subtle tabular">{formatTime(slot.startTime)}</div>
      <div className={cn('flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg px-3 py-2 text-[12.5px]', FREE_TIME_STYLE)}>
        <Coffee size={14} aria-hidden="true" className="shrink-0" />
        <span className="font-semibold">{formatDuration(slot.minutes)} free</span>
        <span className="ml-auto text-[11.5px] opacity-80 tabular">
          {formatTime(slot.startTime)} – {formatTime(slot.endTime)}
        </span>
      </div>
    </li>
  )
}
