import { formatTime, minutesToTime } from '../../lib/dates.js'

/** The current time as a line across a vertical timeline (an <li> in its list). */
export function NowMarker({ nowMinutes }) {
  return (
    <li className="relative flex items-center gap-3 py-1" aria-label="Current time">
      <span className="w-[58px] shrink-0 text-right text-[11.5px] font-semibold text-brand-600 dark:text-brand-300 tabular">
        {formatTime(minutesToTime(nowMinutes))}
      </span>
      <span className="relative z-10 size-2.5 shrink-0 rounded-full bg-brand-500 ring-4 ring-brand-500/15" aria-hidden="true" />
      <span className="h-px flex-1 bg-brand-500/50" aria-hidden="true" />
    </li>
  )
}
