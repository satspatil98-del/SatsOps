import { cn } from '../../../lib/cn.js'
import { MARKER_DOTS } from '../../../components/timetable/calendarStyles.js'

/** Up to four dots: classes, exams, other events and open tasks due. */
export function MarkerDots({ markers, isInverted = false, className }) {
  const eventCount = markers.events.length - markers.examCount
  const dots = [
    markers.classCount > 0 && 'class',
    markers.examCount > 0 && 'exam',
    eventCount > 0 && 'event',
    markers.dueCount > 0 && 'due',
  ].filter(Boolean)
  return (
    <span className={cn('flex h-1.5 items-center gap-0.5', className)} aria-hidden="true">
      {dots.map((kind) => (
        <span key={kind} className={cn('size-1.5 rounded-full', MARKER_DOTS[kind], isInverted && 'ring-1 ring-white/70')} />
      ))}
    </span>
  )
}
