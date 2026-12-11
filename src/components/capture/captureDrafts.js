import { buildRevisionDates } from '../../lib/capture.js'
import { validateTaskInput } from '../../lib/tasks.js'
import { validateEventInput } from '../../lib/timetable.js'

/** Turn extracted items into editable drafts (all included, exams with revision on). */
export function toDrafts(items, today) {
  return items.map((item) => ({
    ...item,
    isIncluded: true,
    includeRevision: item.type === 'exam' && buildRevisionDates(item.date, today).length > 0,
    location: item.location ?? '',
    startTime: item.startTime ?? '',
    endTime: item.endTime ?? '',
  }))
}

/** A blank task draft, for when nothing was detected but the user wants to keep the text. */
export function blankDraft(text, today) {
  const firstLine = text.split('\n').map((line) => line.trim()).find((line) => line.length > 3) ?? ''
  return {
    key: `manual-${Date.now()}`,
    type: 'task',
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

export const hasErrors = (errors) => Object.values(errors).some(Boolean)
