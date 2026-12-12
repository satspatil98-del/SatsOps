import { buildRevisionDates } from '../../lib/capture.js'
import { formatShortDate, formatTime, formatWeekdayShort } from '../../lib/dates.js'
import { mergeEventChange } from '../../lib/importDiff.js'
import { validateTaskInput } from '../../lib/tasks.js'
import { formatDays } from '../../lib/timetableImport.js'
import { validateEventInput, validateFixedEventInput } from '../../lib/timetable.js'

/**
 * Turn found items into editable drafts. Items already saved start unticked;
 * changed ones show their merged new details; new exams get revision tasks.
 */
export function toDrafts(items, today) {
  return items.map((item) => {
    const merged = item.status === 'changed' && item.previous ? mergeEventChange(item, item.previous) : {}
    return {
      ...item,
      ...merged,
      isIncluded: item.status !== 'unchanged',
      includeRevision: item.type === 'exam' && item.status !== 'changed' && buildRevisionDates(item.date, today).length > 0,
      location: merged.location ?? item.location ?? '',
      startTime: merged.startTime ?? item.startTime ?? '',
      endTime: merged.endTime ?? item.endTime ?? '',
    }
  })
}

/** Weekly classes as editable drafts; those already on the timetable start unticked. */
export function toClassDrafts(classes) {
  return classes.map((entry) => ({ ...entry, location: entry.location ?? '', isIncluded: entry.status !== 'unchanged' }))
}

/** A blank task draft, for when nothing was detected but the user wants to keep the text. */
export function blankDraft(text, today) {
  const firstLine = text.split('\n').map((line) => line.trim()).find((line) => line.length > 3) ?? ''
  return {
    key: `manual-${Date.now()}`,
    type: 'task',
    status: 'new',
    title: firstLine.slice(0, 120),
    date: today,
    startTime: '',
    endTime: '',
    location: '',
    priority: 3,
    category: 'Personal',
    estimatedMinutes: 30,
    flags: [],
    sourceText: '',
    isIncluded: true,
    includeRevision: false,
  }
}

/** Field errors for one draft, using the same rules as the manual forms. */
export function validateDraft(draft) {
  if (draft.type === 'task') {
    const { errors } = validateTaskInput({ ...draft, dueDate: draft.date })
    if (!draft.date) errors.date = 'Choose a date.'
    return { title: errors.title, date: errors.date ?? errors.dueDate }
  }
  const { errors } = validateEventInput({ ...draft, type: draft.type })
  return { title: errors.title, date: errors.date, startTime: errors.startTime, endTime: errors.endTime }
}

/** Field errors for one class draft (removals have nothing to check). */
export function validateClassDraft(draft) {
  if (draft.status === 'removed') return {}
  return validateFixedEventInput(draft).errors
}

export const hasErrors = (errors) => Object.values(errors ?? {}).some(Boolean)

const timeRange = (startTime, endTime) =>
  startTime ? (endTime ? `${formatTime(startTime)}–${formatTime(endTime)}` : formatTime(startTime)) : 'All day'

/** "Mon, Wed, Fri · 9:00 am–10:30 am · Room 204" */
export function describeClass(entry) {
  return [formatDays(entry.daysOfWeek), timeRange(entry.startTime, entry.endTime), entry.location].filter(Boolean).join(' · ')
}

/** "Tue 15 Dec · 4:30 pm–5:15 pm · Computer Lab 2" */
export function describeEvent(event) {
  const day = `${formatWeekdayShort(event.date)} ${formatShortDate(event.date).replace(/ \d{4}$/, '')}`
  return [day, timeRange(event.startTime, event.endTime), event.location]
    .filter(Boolean)
    .join(' · ')
}
