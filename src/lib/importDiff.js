/**
 * Compare what a photo or file contains with what is already saved, so a re-upload
 * shows New, Changed, Unchanged and Removed instead of adding duplicates.
 *
 * Classes are compared only on the days the upload covers: a revised Mon/Wed/Fri
 * timetable leaves Tuesday and Thursday alone. Removals are suggested only when the
 * user compares with an earlier upload (or with the classes they typed in).
 */
import { minutesToTime, timeToMinutes } from './dates.js'

export const MANUAL_SOURCE = 'manual'

const normalise = (text) => (text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const sameDays = (a, b) => a.length === b.length && a.every((day) => b.includes(day))
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]

/** Which upload a saved record came from: its file name, or 'manual' for typed-in records. */
export function getSourceKey(record) {
  if (record.sourceFile) return record.sourceFile
  return record.source === 'photo' || record.source === 'file' ? null : MANUAL_SOURCE
}

const GENERIC_WORDS = new Set([
  'v', 'final', 'updated', 'update', 'revised', 'new', 'latest', 'copy', 'draft', 'version', 'rev', 'img', 'image',
  'photo', 'screenshot', 'scan', 'scanned', 'whatsapp', 'pxl', 'dsc', 'at', 'document', 'file', 'untitled', 'pm', 'am',
])

/** "MBA-Timetable v2 (1).xlsx" → ["mba", "timetable"] */
function nameWords(fileName) {
  return normalise(fileName.replace(/\.[a-z0-9]{2,5}$/i, ''))
    .split(' ')
    .filter((word) => word && !/^v?\d+$/.test(word) && !GENERIC_WORDS.has(word))
}

/**
 * The earlier upload a new file most likely replaces: the same name, or the same
 * words once versions and dates are ignored ("timetable-v2.xlsx" → "timetable.xlsx").
 * Camera and screenshot names ("IMG_2041.jpg") never match.
 * @param {string} fileName
 * @param {string[]} sourceFiles earlier upload names, most recent first
 */
export function findCompareSource(fileName, sourceFiles) {
  const exact = sourceFiles.find((name) => name.toLowerCase() === fileName.toLowerCase())
  if (exact) return exact
  const words = nameWords(fileName)
  if (!words.length) return null
  const covers = (a, b) => a.every((word) => b.includes(word))
  const scored = sourceFiles
    .map((name) => ({ name, other: nameWords(name) }))
    .filter(({ other }) => other.length && (covers(words, other) || covers(other, words)))
  const equal = scored.find(({ other }) => other.length === words.length && covers(words, other))
  return (equal ?? scored[0])?.name ?? null
}

/** Days a saved class has within the days an upload covers. */
const visibleDays = (record, covered) => record.daysOfWeek.filter((day) => covered.includes(day))

const sameClassDetails = (a, b) =>
  a.startTime === b.startTime && a.endTime === b.endTime && normalise(a.location) === normalise(b.location)

/**
 * @param {object[]} imported classes from analyseBlocks
 * @param {object[]} existing saved fixed events
 * @param {{ compareSource?: string | null, coveredDays?: number[] }} options
 * @returns {object[]} imported classes with status 'new' | 'changed' | 'unchanged', then
 *   status 'removed' entries for saved classes; changed and removed entries carry
 *   `existingId` and `previous`, and the days to keep (`daysOfWeek`, `remainingDays`).
 */
export function diffClasses(imported, existing, { compareSource = null, coveredDays = [] } = {}) {
  const covered = coveredDays.length ? coveredDays : ALL_DAYS
  const used = new Set()
  const results = imported.map((entry) => ({ ...entry, status: 'new', existingId: null, previous: null }))

  // Unchanged: the same class is already saved, wherever it came from.
  for (const result of results) {
    const match = existing.find(
      (record) =>
        !used.has(record.id) &&
        normalise(record.title) === normalise(result.title) &&
        sameClassDetails(record, result) &&
        sameDays(visibleDays(record, covered), result.daysOfWeek),
    )
    if (match) {
      used.add(match.id)
      Object.assign(result, { status: 'unchanged', existingId: match.id })
    }
  }

  // Changed: a class with the same name moved day, time or room.
  const base = existing.filter(
    (record) =>
      !used.has(record.id) &&
      visibleDays(record, covered).length > 0 &&
      (!compareSource || getSourceKey(record) === compareSource),
  )
  const titles = new Set(results.filter((result) => result.status === 'new').map((result) => normalise(result.title)))
  for (const title of titles) {
    const incoming = results.filter((result) => result.status === 'new' && normalise(result.title) === title)
    let saved = base.filter((record) => !used.has(record.id) && normalise(record.title) === title)
    const pair = (result, record) => {
      used.add(record.id)
      saved = saved.filter((candidate) => candidate.id !== record.id)
      const keptDays = record.daysOfWeek.filter((day) => !covered.includes(day))
      Object.assign(result, {
        status: 'changed',
        existingId: record.id,
        previous: record,
        daysOfWeek: [...new Set([...keptDays, ...result.daysOfWeek])].sort((a, b) => a - b),
        category: record.category,
      })
    }
    for (const result of incoming) {
      const match = saved.find((record) => record.startTime === result.startTime && record.endTime === result.endTime)
      if (match) pair(result, match)
    }
    for (const result of incoming.filter((entry) => entry.status === 'new')) {
      const match = saved.find((record) => record.startTime === result.startTime)
      if (match) pair(result, match)
    }
    const left = incoming.filter((entry) => entry.status === 'new')
    if (left.length === 1 && saved.length === 1) pair(left[0], saved[0])
  }

  if (!compareSource) return results

  // Removed: in the earlier upload, but not in this one.
  const removed = base
    .filter((record) => !used.has(record.id))
    .map((record) => ({
      key: `removed-${record.id}`,
      title: record.title,
      category: record.category,
      daysOfWeek: record.daysOfWeek,
      startTime: record.startTime,
      endTime: record.endTime,
      location: record.location ?? '',
      status: 'removed',
      existingId: record.id,
      previous: record,
      remainingDays: record.daysOfWeek.filter((day) => !covered.includes(day)),
    }))
  return [...results, ...removed]
}

const hasDifferentDetails = (item, record) =>
  (item.startTime && item.startTime !== record.startTime) ||
  (item.endTime && item.endTime !== record.endTime) ||
  (item.location && normalise(item.location) !== normalise(record.location))

/**
 * Exams, events and tasks compared with saved ones. An exam with the same name on a
 * new date (and no other upcoming one) is "changed", so "the quiz has moved" updates it.
 * @returns {object[]} items with status 'new' | 'changed' | 'unchanged', existingId and previous
 */
export function diffItems(items, { events, tasks, today }) {
  return items.map((item) => {
    const title = normalise(item.title)
    if (item.type === 'task') {
      const match = tasks.find((task) => normalise(task.title) === title && task.dueDate === item.date)
      return { ...item, status: match ? 'unchanged' : 'new', existingId: match?.id ?? null, previous: null }
    }

    const candidates = events.filter((event) => normalise(event.title) === title)
    const sameDate = candidates.find((event) => event.date === item.date)
    if (sameDate) {
      const status = hasDifferentDetails(item, sameDate) ? 'changed' : 'unchanged'
      return { ...item, status, existingId: sameDate.id, previous: status === 'changed' ? sameDate : null }
    }
    const upcoming = candidates.filter((event) => event.date >= today)
    const sameTitleInUpload = items.filter((other) => other.type !== 'task' && normalise(other.title) === title).length
    if (upcoming.length === 1 && sameTitleInUpload === 1) {
      return { ...item, status: 'changed', existingId: upcoming[0].id, previous: upcoming[0] }
    }
    return { ...item, status: 'new', existingId: null, previous: null }
  })
}

/**
 * The new start, end and place for a changed event. A missing end keeps the old
 * length ("moved to 4:30 pm" for a 45-minute quiz ends at 5:15 pm).
 */
export function mergeEventChange(item, previous) {
  const startTime = item.startTime || previous.startTime || null
  let endTime = item.endTime || null
  if (!endTime && previous.startTime && previous.endTime && startTime) {
    const length = timeToMinutes(previous.endTime) - timeToMinutes(previous.startTime)
    const end = timeToMinutes(startTime) + length
    endTime = item.startTime ? (end < 24 * 60 ? minutesToTime(end) : null) : previous.endTime
  }
  return {
    date: item.date,
    startTime,
    endTime: endTime && startTime && endTime > startTime ? endTime : null,
    location: item.location || previous.location || '',
  }
}
