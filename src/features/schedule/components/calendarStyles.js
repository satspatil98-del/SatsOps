import { CATEGORY_STYLES } from '../../../components/timetable/timetableStyles.js'

/** Event colours: exams are rose, other one-off events fuchsia. Classes keep their timetable colours. */
export const EVENT_STYLES = Object.freeze({
  exam: 'border-l-rose-500 bg-rose-50/80 dark:bg-rose-500/12',
  event: 'border-l-fuchsia-500 bg-fuchsia-50/80 dark:bg-fuchsia-500/12',
})

/** Planned task blocks are outlined, so they read as flexible rather than fixed. */
export const TASK_BLOCK_STYLE = 'border border-dashed border-line-strong bg-surface'

export const FREE_TIME_STYLE =
  'border border-dashed border-emerald-300 bg-emerald-50/60 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/[0.06] dark:text-emerald-300'

/** Small dots on the week strip and month grid. */
export const MARKER_DOTS = Object.freeze({
  class: 'bg-brand-500',
  exam: 'bg-rose-500',
  event: 'bg-fuchsia-500',
  due: 'bg-orange-500',
})

/** Background and border classes for a timeline item. */
export function getItemBlockStyle(item) {
  if (item.kind === 'task') return TASK_BLOCK_STYLE
  const tint = item.kind === 'event' ? EVENT_STYLES[item.eventType] ?? EVENT_STYLES.event : CATEGORY_STYLES[item.category] ?? CATEGORY_STYLES.other
  return `border-l-[3px] ${tint}`
}

/** Same as getItemBlockStyle, for a raw all-day event. */
export function getEventBlockStyle(event) {
  return `border-l-[3px] ${EVENT_STYLES[event.type] ?? EVENT_STYLES.event}`
}
