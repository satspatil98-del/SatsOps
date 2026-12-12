/**
 * Read weekly classes and dated items from the blocks a document reader returns
 * (`{ kind: 'text', text }` or `{ kind: 'table', rows }`).
 *
 * A weekly timetable can be:
 * - a grid: weekdays across the top and times down the side (or the other way round)
 * - a list: one row per class with Day, Start/End (or Time), Subject and Room columns
 * - lines of text: "Monday 9:00–10:30 Corporate Strategy, Room 204", or a weekday
 *   heading followed by timed lines
 *
 * An exam grid (dates down the side, exam slots across the top, a subject in
 * each cell) becomes one exam per filled cell. Everything else (emails, exam
 * lists, notices) goes to `extractItems`, which finds exams, events and deadlines
 * with dates.
 *
 * Class shape: { key, title, category, daysOfWeek, startTime, endTime, location, sourceText }
 */
import { buildItem, detectType, examLabel, extractItems, findExplicitDates, findLocation } from './capture.js'
import { getDayOfWeek, minutesToTime, timeToMinutes } from './dates.js'

const DAY_NAMES = [
  ['sunday', 'sun'],
  ['monday', 'mon'],
  ['tuesday', 'tue', 'tues'],
  ['wednesday', 'wed', 'weds'],
  ['thursday', 'thu', 'thur', 'thurs'],
  ['friday', 'fri'],
  ['saturday', 'sat'],
]
const DAY_WORD = '(?:sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:s|nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)'
const WEEKDAYS = [1, 2, 3, 4, 5]
const DEFAULT_MINUTES = 60
const TIMETABLE_WORDS = /\b(time-?table|schedule|routine|classes)\b/i

/** Cells that are not a class: breaks, free periods, dashes. */
const BREAK_CELL = /^(?:(?:lunch|tea|short|long)\s*)?(?:break|recess)$|^lunch$|^free(?:\s+(?:period|slot|time))?$|^holiday$|^no\s+(?:class|lecture|session)s?$|^[-–—_.x/]+$|^n\/?a$/i

const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim()
const normalise = (text) => clean(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// -------------------------------------------------------------------- days

/** A single weekday name ("Mon", "Tuesday", "THURS") → 0–6, else null. */
export function parseWeekday(text) {
  const word = clean(text).toLowerCase().replace(/[.:,]+$/, '')
  const index = DAY_NAMES.findIndex((names) => names.includes(word))
  return index === -1 ? null : index
}

/**
 * Days named in a cell: "Mon–Fri", "Tue, Thu", "Tue & Thu", "Weekdays", "Daily".
 * @returns {number[]} sorted 0–6, empty when none
 */
export function parseDays(text) {
  const value = clean(text).toLowerCase()
  if (!value) return []
  if (/^(daily|every\s*day|all\s*days|mon(?:day)?\s*(?:-|–|—|to)\s*sun(?:day)?)$/.test(value)) return [0, 1, 2, 3, 4, 5, 6]
  if (/^(weekdays?|mon(?:day)?\s*(?:-|–|—|to)\s*fri(?:day)?)$/.test(value)) return [...WEEKDAYS]
  if (/^weekends?$/.test(value)) return [0, 6]

  const days = new Set()
  const tokens = value.split(/\s*(?:,|&|\/|\band\b|\+)\s*/).filter(Boolean)
  for (const token of tokens) {
    const range = token.match(new RegExp(`^(${DAY_WORD})\\s*(?:-|–|—|to)\\s*(${DAY_WORD})$`))
    if (range) {
      const from = parseWeekday(range[1])
      const to = parseWeekday(range[2])
      for (let day = from; ; day = (day + 1) % 7) {
        days.add(day)
        if (day === to) break
      }
      continue
    }
    const day = parseWeekday(token)
    if (day === null) return []
    days.add(day)
  }
  return [...days].sort((a, b) => a - b)
}

// ------------------------------------------------------------------- times

const MERIDIEM = '([ap])\\.?\\s?m\\.?'
const CLOCK = `(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:${MERIDIEM})?`
const RANGE = new RegExp(`(?<![\\d:.])${CLOCK}\\s*(?:-|–|—|to|till|until)\\s*${CLOCK}(?![\\d:])`, 'i')
const MILITARY_RANGE = /(?<!\d)([01]\d|2[0-3])([0-5]\d)\s*(?:hrs?)?\s*(?:-|–|—|to)\s*([01]\d|2[0-3])([0-5]\d)(?!\d)/i
const SINGLE = new RegExp(`(?<![\\d:.])(\\d{1,2})(?:[:.](\\d{2}))\\s*(?:${MERIDIEM})?(?![\\d:])|(?<![\\d:.])(\\d{1,2})\\s*${MERIDIEM}`, 'i')

/**
 * Minutes after midnight for one clock reading. Without am/pm, 1–6 o'clock means
 * afternoon (classes rarely start before 7 am) unless written with a leading zero.
 */
function toMinutes(hourText, minuteText, meridiem) {
  let hour = Number(hourText)
  const minutes = Number(minuteText ?? 0)
  if (minutes > 59) return null
  if (meridiem) {
    if (hour < 1 || hour > 12) return null
    const isPm = meridiem.toLowerCase() === 'p'
    if (isPm && hour !== 12) hour += 12
    if (!isPm && hour === 12) hour = 0
  } else {
    if (hour > 23) return null
    if (hour >= 1 && hour <= 6 && !hourText.startsWith('0')) hour += 12
  }
  return hour * 60 + minutes
}

const asTime = (minutes) => (minutes === null || minutes >= 24 * 60 ? null : minutesToTime(minutes))

/**
 * The first time range in `text`: "09:00 – 10:30", "9:00 AM - 10:30 AM", "9.00-10.30",
 * "0900-1030", "11-1", "2 to 4 pm". @returns {{ startTime, endTime } | null}
 */
export function parseTimeRange(text) {
  const value = text ?? ''
  const military = value.match(MILITARY_RANGE)
  if (military && Number(military[2]) % 5 === 0 && Number(military[4]) % 5 === 0) {
    const start = Number(military[1]) * 60 + Number(military[2])
    const end = Number(military[3]) * 60 + Number(military[4])
    if (end > start) return { startTime: asTime(start), endTime: asTime(end) }
  }

  const match = value.match(RANGE)
  if (!match) return null
  const [, h1, m1, mer1, h2, m2, mer2] = match
  // "9-10" with no minutes and no am/pm is too vague to be a time on its own… unless it is the whole cell.
  if (m1 === undefined && m2 === undefined && !mer1 && !mer2 && clean(value) !== clean(match[0])) return null
  const end = toMinutes(h2, m2, mer2)
  let start = toMinutes(h1, m1, mer1 ?? (mer2 && Number(h1) <= Number(h2) ? mer2 : undefined))
  if (start === null || end === null) return null
  if (!mer1 && mer2 && start >= end) start = toMinutes(h1, m1, mer2.toLowerCase() === 'p' ? 'a' : 'p')
  let endMinutes = end
  if (endMinutes <= start && !mer2 && endMinutes < 12 * 60) endMinutes += 12 * 60
  if (start === null || endMinutes <= start || endMinutes - start > 12 * 60) return null
  return { startTime: asTime(start), endTime: asTime(endMinutes) }
}

/** A single time ("14:00", "2:00 PM", "9.30", "4 pm"). @returns {string | null} HH:mm */
export function parseTime(text) {
  const match = (text ?? '').match(SINGLE)
  if (!match) return null
  const minutes = match[1] !== undefined ? toMinutes(match[1], match[2], match[3]) : toMinutes(match[4], undefined, match[5])
  return asTime(minutes)
}

// ------------------------------------------------------------------- cells

const PLACE_HINT = /\d|\b(room|hall|lab|block|building|floor|court|ground|online|zoom|meet|teams|auditorium|library|wing|campus|centre|center|studio)\b/i

/** Split "Corporate Strategy\nRoom 204" or "Corporate Strategy (Room 204)" into a title and a place. */
export function splitCell(text) {
  const raw = (text ?? '').replace(/\r/g, '').trim()
  let title = raw
  let location = ''

  const found = findLocation(raw.replace(/\n/g, ' '))
  const flat = raw.replace(/\n/g, ' ')
  const at = found ? flat.toLowerCase().indexOf(found.toLowerCase()) : -1
  if (at >= 0) {
    location = flat.slice(at, at + found.length)
    title = flat.slice(0, at) + flat.slice(at + found.length)
  } else {
    const lines = raw.split('\n').map(clean).filter(Boolean)
    const parenthetical = flat.match(/\(([^()]{1,30})\)\s*$/)
    if (lines.length > 1 && lines.at(-1).length <= 30 && PLACE_HINT.test(lines.at(-1))) {
      location = lines.at(-1)
      title = lines.slice(0, -1).join(' ')
    } else if (parenthetical && PLACE_HINT.test(parenthetical[1]) && /\d/.test(parenthetical[1])) {
      location = parenthetical[1]
      title = flat.slice(0, parenthetical.index)
    }
  }

  title = clean(title)
    .replace(/\(\s*\)|\[\s*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:|–—-]+|[\s,;:|–—(-]+$/g, '')
    .trim()
  return { title, location: clean(location).replace(/^[\s,;:|(–—-]+|[\s,;:|)–—-]+$/g, '') }
}

const isBreak = (text) => BREAK_CELL.test(clean(text))

/** A best guess at the timetable category for a class name. */
export function guessCategory(title) {
  if (/\blab\b|laboratory|practical/i.test(title)) return 'lab'
  if (/\b(gym|football|cricket|badminton|basketball|volleyball|tennis|yoga|run|running|swim|swimming|sport|sports|workout|fitness|training|practice)\b/i.test(title))
    return 'sport'
  if (/\b(stand-?up|meeting|shift|office|client|sprint|scrum|work)\b/i.test(title)) return 'work'
  if (/\b(session|seminar|workshop|webinar|guest|club|mentoring|placement)\b/i.test(title)) return 'session'
  if (/\breview\b/i.test(title)) return 'review'
  return 'class'
}

// -------------------------------------------------------------- recognisers

/** Swap rows and columns. */
export function transpose(rows) {
  const width = Math.max(0, ...rows.map((row) => row.length))
  return Array.from({ length: width }, (_, column) => rows.map((row) => row[column] ?? ''))
}

/** One class per (day, slot) cell, before grouping. */
function slot(title, location, day, startTime, endTime, sourceText) {
  return { title, location, day, startTime, endTime, sourceText }
}

/**
 * Weekdays across a header row and times down one column.
 * @returns {{ slots, coveredDays } | null}
 */
function readGrid(rows) {
  const headerIndex = rows.slice(0, 6).findIndex((row) => new Set(row.map(parseWeekday).filter((day) => day !== null)).size >= 2)
  if (headerIndex === -1) return null
  const header = rows[headerIndex]
  const dayColumns = header.map((cell, column) => ({ column, day: parseWeekday(cell) })).filter(({ day }) => day !== null)
  // A real header names each day once; a column of days from a list table repeats them.
  if (new Set(dayColumns.map(({ day }) => day)).size !== dayColumns.length) return null
  const body = rows.slice(headerIndex + 1)

  // The time column: the non-day column with the most readable times.
  let timeColumn = -1
  let bestCount = 1
  for (let column = 0; column < header.length; column += 1) {
    if (dayColumns.some((entry) => entry.column === column)) continue
    const count = body.filter((row) => parseTimeRange(row[column]) || parseTime(row[column])).length
    if (count > bestCount) {
      bestCount = count
      timeColumn = column
    }
  }
  if (timeColumn === -1) return null

  const timedRows = body
    .map((row) => ({ row, range: parseTimeRange(row[timeColumn]), start: parseTime(row[timeColumn]) }))
    .filter(({ range, start }) => range || start)
  if (timedRows.length < 2) return null

  const slots = []
  timedRows.forEach(({ row, range, start }, index) => {
    const startTime = range?.startTime ?? start
    const nextStart = timedRows[index + 1]?.range?.startTime ?? timedRows[index + 1]?.start
    let endTime = range?.endTime
    if (!endTime) endTime = nextStart && nextStart > startTime ? nextStart : asTime(timeToMinutes(startTime) + DEFAULT_MINUTES)
    for (const { column, day } of dayColumns) {
      const cell = row[column] ?? ''
      if (!clean(cell) || isBreak(cell)) continue
      const { title, location } = splitCell(cell)
      if (!title || isBreak(title) || parseTimeRange(title)) continue
      slots.push(slot(title, location, day, startTime, endTime, clean(`${header[column]} ${row[timeColumn]}: ${cell}`)))
    }
  })
  if (slots.length === 0) return null
  return { slots: mergeConsecutive(slots), coveredDays: dayColumns.map(({ day }) => day) }
}

/** The same class in back-to-back slots (a merged cell) becomes one longer class. */
function mergeConsecutive(slots) {
  const sorted = [...slots].sort((a, b) => a.day - b.day || a.startTime.localeCompare(b.startTime))
  const merged = []
  for (const current of sorted) {
    const previous = merged.at(-1)
    const gap = previous ? timeToMinutes(current.startTime) - timeToMinutes(previous.endTime) : Infinity
    if (previous && previous.day === current.day && previous.title === current.title && previous.location === current.location && gap >= 0 && gap <= 15) {
      previous.endTime = current.endTime
    } else merged.push({ ...current })
  }
  return merged
}

const HEADER_LABELS = {
  day: /^(day|days|weekday|week\s*day|on)$/i,
  time: /^(time|timing|timings|slot|period|hours|when)$/i,
  start: /^(start|starts|start\s*time|from|begins?|begin\s*time)$/i,
  end: /^(end|ends|end\s*time|to|until|till|finish|finishes)$/i,
  title: /^(subject|course|class|activity|title|event|name|module|paper|lecture|session|what|description)$/i,
  location: /^(room|venue|location|place|where|hall|classroom|lab)$/i,
  date: /^(date|dated)$/i,
}

/**
 * One class per row, with labelled columns.
 * @returns {{ slots, coveredDays } | null}
 */
function readList(rows) {
  for (let headerIndex = 0; headerIndex < Math.min(rows.length, 6); headerIndex += 1) {
    const columns = {}
    rows[headerIndex].forEach((cell, column) => {
      const label = clean(cell).replace(/[:*]+$/, '')
      for (const [key, pattern] of Object.entries(HEADER_LABELS)) {
        if (columns[key] === undefined && pattern.test(label)) {
          columns[key] = column
          break
        }
      }
    })
    if (columns.day === undefined || columns.date !== undefined) continue
    if (columns.time === undefined && columns.start === undefined) continue
    if (columns.title === undefined) {
      const used = new Set(Object.values(columns))
      const free = rows[headerIndex].findIndex((cell, column) => clean(cell) && !used.has(column))
      if (free === -1) continue
      columns.title = free
    }

    const slots = []
    let days = []
    for (const row of rows.slice(headerIndex + 1)) {
      const dayCell = clean(row[columns.day])
      if (dayCell) days = parseDays(dayCell)
      const range = columns.time !== undefined ? parseTimeRange(row[columns.time]) : null
      const startTime = range?.startTime ?? parseTime(row[columns.start])
      if (!days.length || !startTime) continue
      const endTime = range?.endTime ?? parseTime(row[columns.end]) ?? asTime(timeToMinutes(startTime) + DEFAULT_MINUTES)
      if (endTime <= startTime) continue
      const titleCell = row[columns.title] ?? ''
      if (!clean(titleCell) || isBreak(titleCell)) continue
      const split = columns.location === undefined ? splitCell(titleCell) : { title: clean(titleCell), location: '' }
      const location = columns.location === undefined ? split.location : clean(row[columns.location])
      for (const day of days) slots.push(slot(split.title, location, day, startTime, endTime, row.map(clean).filter(Boolean).join(' · ')))
    }
    if (slots.length >= 2) return { slots, coveredDays: [...new Set(slots.map(({ day }) => day))] }
  }
  return null
}

const LEADING_DAYS = new RegExp(
  `^\\s*((?:${DAY_WORD})(?:\\s*(?:,|&|/|and|-|–|—|to)\\s*(?:${DAY_WORD}))*)\\b[\\s:,.-]*`,
  'i',
)

/**
 * Lines with a weekday and a time range, or timed lines under a weekday heading.
 * @returns {{ slots, coveredDays, usedLines: Set<number> } | null}
 */
function readLines(text) {
  const lines = (text ?? '').split('\n')
  const slots = []
  const usedLines = new Set()
  let headingDays = []

  lines.forEach((line, index) => {
    const value = clean(line)
    if (!value) return
    const onlyDays = parseDays(value.replace(/[:.]+$/, ''))
    if (onlyDays.length) {
      headingDays = onlyDays
      usedLines.add(index)
      return
    }
    if (findExplicitDates(value, '2000-01-01').length) {
      headingDays = []
      return
    }
    const range = parseTimeRange(value)
    if (!range) return
    const leading = value.match(LEADING_DAYS)
    const days = leading ? parseDays(leading[1]) : headingDays
    if (!days.length) return

    let rest = leading ? value.slice(leading[0].length) : value
    const timeMatch = rest.match(MILITARY_RANGE) ?? rest.match(RANGE)
    if (timeMatch) rest = rest.slice(0, timeMatch.index) + ' ' + rest.slice(timeMatch.index + timeMatch[0].length)
    const { title, location } = splitCell(rest.replace(/\s*[|]\s*/g, ' ').replace(/^[\s:,.–—-]+/, ''))
    if (!title || isBreak(title)) return
    usedLines.add(index)
    for (const day of days) slots.push(slot(title, location, day, range.startTime, range.endTime, value))
  })

  const timedLines = new Set(slots.map((entry) => entry.sourceText))
  if (timedLines.size < 2) return null
  return { slots, coveredDays: [...new Set(slots.map(({ day }) => day))], usedLines }
}

/**
 * A table read as a weekly timetable (list, grid or sideways grid), else null.
 * @returns {{ slots: object[], coveredDays: number[] } | null}
 */
export function readWeeklyTable(rows) {
  return readList(rows) ?? readGrid(rows) ?? readGrid(transpose(rows))
}

/** Slots with the same title, time and place become one class on several days. */
function groupSlots(slots) {
  const groups = new Map()
  for (const entry of slots) {
    const id = [normalise(entry.title), entry.startTime, entry.endTime, normalise(entry.location)].join('|')
    const group = groups.get(id)
    if (group) {
      if (!group.daysOfWeek.includes(entry.day)) group.daysOfWeek.push(entry.day)
    } else {
      groups.set(id, {
        title: entry.title,
        category: guessCategory(entry.title),
        daysOfWeek: [entry.day],
        startTime: entry.startTime,
        endTime: entry.endTime,
        location: entry.location,
        sourceText: entry.sourceText,
      })
    }
  }
  return [...groups.values()]
    .map((entry) => ({ ...entry, daysOfWeek: entry.daysOfWeek.sort((a, b) => a - b) }))
    .sort((a, b) => sortDay(a.daysOfWeek[0]) - sortDay(b.daysOfWeek[0]) || a.startTime.localeCompare(b.startTime))
    .map((entry, index) => ({ key: `class-${index}`, ...entry }))
}

/** Monday first, Sunday last. */
const sortDay = (day) => (day === 0 ? 7 : day)

// ------------------------------------------- exam grids (dates × time slots)

/** Columns that never hold an exam: row numbers, weekdays, rooms, notes. */
const NOT_SUBJECT_HEADER = /\b(?:s\.?\s?no|sr\.?\s?no|serial|days?|venue|rooms?|halls?|location|place|remarks?|notes?|duration|reporting)\b/i
/** A column headed "Subject" or "Course" means one exam per row: a list, not a grid. */
const LIST_HEADER = /^(?:subject|course|course\s+name|paper|exam|examination|module|title)s?$/i
/** Cells that mean "no exam in this slot". */
const EMPTY_SLOT = /^(?:[-–—_.x/\s]+|n\/?a|nil|none|no\s+exams?|holiday|free|break)$/i
/** A course code in brackets, "(701FI0E011)", or one cut off at the end of the cell. */
const COURSE_CODE = /\(\s*[A-Z0-9][A-Z0-9 ./-]*\d[A-Z0-9 ./-]*\)?|\(\s*[A-Z0-9]{4,}\s*$/g
/** What is left of a code whose start was misread: ":033)" at the end of a cell. */
const CODE_FRAGMENT = /\s[^\sa-z]*\d[^\sa-z]*\)\s*$/
const SMALL_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with'])

/** Mostly capital letters: a heading style worth turning into title case. */
function isShouting(text) {
  const letters = text.replace(/[^A-Za-z]/g, '')
  return letters.length >= 6 && letters.replace(/[^A-Z]/g, '').length / letters.length >= 0.8
}

/** "MARKETING AND THE DIGITAL CONSUMER" → "Marketing and the Digital Consumer"; "AI" stays "AI". */
function toTitleCase(text) {
  // OCR reads a capital I as a lower-case l inside capitals ("Al-POWERED").
  const fixed = text.replace(/(?<=[A-Z])l(?=[^a-z]|$)|(?<=^|[^A-Za-z])l(?=[A-Z])/g, 'I')
  let isFirst = true
  return fixed.replace(/[A-Za-z][A-Za-z']*/g, (word) => {
    const lower = word.toLowerCase()
    const result = !isFirst && SMALL_WORDS.has(lower) ? lower : word.length <= 2 ? word.toUpperCase() : lower.charAt(0).toUpperCase() + lower.slice(1)
    isFirst = false
    return result
  })
}

/**
 * A subject name from a table cell: lines joined (and words split by a hyphen
 * at a line break mended), course codes and footnote marks dropped, capitals
 * turned into title case.
 */
export function tidySubject(text) {
  let value = (text ?? '').replace(/-\n(?=[a-z])/g, '').replace(/\s*\n\s*/g, ' ')
  value = value.replace(COURSE_CODE, ' ').replace(CODE_FRAGMENT, ' ').replace(/[#*†‡]+(?=\s|$)/g, ' ')
  value = clean(value).replace(/^[\s,;:|[\]{}()'"_~–—-]+|[\s,;:|[\]{}('"_~–—-]+$/g, '')
  return isShouting(value) ? toTitleCase(value) : value
}

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const MONTH_START = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)'
/** Letters OCR confuses with digits. */
const OCR_DIGITS = { S: '5', s: '5', O: '0', o: '0', I: '1', l: '1', '|': '1', Z: '2', z: '2', B: '8', G: '6', b: '6', g: '9', q: '9' }
/** Ends of weekday names, for cells cut off at the left ("onday", "uesday"). */
const WEEKDAY_ENDINGS = [['nesday', 3], ['rsday', 4], ['esday', 2], ['turday', 6], ['riday', 5], ['onday', 1], ['unday', 0]]

/** How many single-letter edits turn one word into another. */
function editDistance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = current
  }
  return previous[b.length]
}

/** Mend OCR slips in a date: "Decmber" → "December", "S January" → "5 January". */
function repairDateText(text) {
  const months = text.replace(/[A-Za-z]{5,}/g, (word) => MONTH_NAMES.find((month) => editDistance(word.toLowerCase(), month) <= 2) ?? word)
  return months.replace(
    new RegExp(`(^|[\\s,.])([0-9SsOoIl|ZzBGbgq]{1,2})(?=\\s*[,.]?\\s*${MONTH_START})`, 'gi'),
    (match, lead, token) => lead + [...token].map((character) => OCR_DIGITS[character] ?? character).join(''),
  )
}

/** The weekday named in a cell (even with its first letters cut off), or null. */
function findWeekdayWord(text) {
  for (const word of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    const day = parseWeekday(word)
    if (day !== null) return day
    const ending = WEEKDAY_ENDINGS.find(([end]) => word.length >= end.length && word.endsWith(end))
    if (ending) return ending[1]
  }
  return null
}

/**
 * The date in a cell of an exam grid's date column, mending OCR slips, and
 * flagged when the weekday printed beside it doesn't match.
 * @returns {{ dateKey: string, flags: string[] } | null}
 */
export function readDateCell(text, today) {
  const value = clean(text)
  if (!value) return null
  const date = findExplicitDates(value, today)[0] ?? findExplicitDates(repairDateText(value), today)[0]
  if (!date) return null
  const flags = [...date.flags]
  const weekday = findWeekdayWord(value)
  if (weekday !== null && weekday !== getDayOfWeek(date.dateKey)) flags.push('weekday-mismatch')
  return { dateKey: date.dateKey, flags }
}

/** Several subjects in one slot (electives), each ending in its course code. */
function splitSubjects(cell) {
  const codes = [...cell.matchAll(COURSE_CODE)]
  if (codes.length < 2) return [cell]
  const parts = []
  let start = 0
  for (const code of codes) {
    parts.push(cell.slice(start, code.index + code[0].length))
    start = code.index + code[0].length
  }
  if (clean(cell.slice(start))) parts[parts.length - 1] += cell.slice(start)
  return parts
}

const isSubjectCell = (text) => {
  const value = clean(text)
  return value && !EMPTY_SLOT.test(value) && (value.match(/[A-Za-z]/g)?.length ?? 0) >= 3 && parseWeekday(value) === null
}

/**
 * Exams from a grid with dates down one column and exam slots across: each
 * slot's time comes from its column heading ("11:30 am to 1:30 pm"), a time
 * column, or the cell itself. Returns null for anything else (a weekly
 * timetable, or a list with one exam per row, which `extractItems` reads).
 * @param {string[][]} rows
 * @param {{ today: string, occupationType?: string, context?: string }} options context: the heading above the table
 * @returns {{ items: object[] } | null}
 */
export function readExamGrid(rows, { today, occupationType = 'student', context = '' }) {
  const width = Math.max(0, ...rows.map((row) => row.length))
  const dateOf = (cell) => readDateCell(cell, today)
  const dateCounts = Array.from({ length: width }, (_, column) => rows.filter((row) => dateOf(row[column])).length)
  const dateColumn = dateCounts.indexOf(Math.max(...dateCounts))
  if (dateColumn === -1 || dateCounts[dateColumn] < 2) return null

  const firstDated = rows.findIndex((row) => dateOf(row[dateColumn]))
  const header = rows.slice(0, firstDated)
  const body = rows.slice(firstDated)
  const headingOf = (column) => clean(header.map((row) => row[column] ?? '').join(' '))
  if (header.some((row) => row.some((cell) => LIST_HEADER.test(clean(cell))))) return null

  // A column of times sets each row's time; the other columns hold subjects.
  const timeColumn = Array.from({ length: width }, (_, column) => column).find(
    (column) => column !== dateColumn && body.filter((row) => parseTimeRange(row[column] ?? '')).length >= body.length * 0.5,
  )
  const subjectColumns = Array.from({ length: width }, (_, column) => column).filter(
    (column) =>
      column !== dateColumn &&
      column !== timeColumn &&
      !NOT_SUBJECT_HEADER.test(headingOf(column)) &&
      body.some((row) => isSubjectCell(row[column])),
  )
  const slotTimes = Object.fromEntries(subjectColumns.map((column) => [column, parseTimeRange(headingOf(column))]))
  if (subjectColumns.length < 2 && !subjectColumns.some((column) => slotTimes[column])) return null

  const tableText = `${context} ${header.flat().join(' ')}`
  const isExamTable = detectType(tableText) === 'exam' || /date\s*sheet/i.test(tableText)
  const label = isExamTable ? examLabel(tableText) : ''
  const items = []
  let date = null
  let dateText = ''
  for (const row of body) {
    const rowDate = dateOf(row[dateColumn])
    if (rowDate) {
      date = rowDate
      dateText = clean(row[dateColumn])
    } else if (clean(row[dateColumn]) && date) {
      // A date we can't read: keep the one above (a merged cell's usual meaning), but say so.
      date = { dateKey: date.dateKey, flags: ['unread-date'] }
      dateText = clean(row[dateColumn])
    }
    if (!date) continue
    const rowTime = timeColumn === undefined ? null : parseTimeRange(row[timeColumn] ?? '')
    for (const column of subjectColumns) {
      const cell = (row[column] ?? '').trim()
      if (!isSubjectCell(cell)) continue
      const cellTime = parseTimeRange(cell)
      const time = cellTime ?? rowTime ?? slotTimes[column] ?? parseTimeRange(dateText)
      for (const part of splitSubjects(cell)) {
        const subject = tidySubject(cellTime ? part.replace(RANGE, ' ').replace(MILITARY_RANGE, ' ') : part)
        if (!subject) continue
        const timeText = clean(
          cellTime ? cell.match(RANGE)?.[0] : rowTime ? row[timeColumn] : slotTimes[column] ? headingOf(column).match(RANGE)?.[0] : '',
        )
        const type = isExamTable ? 'exam' : time ? 'event' : detectType(`${context} ${cell}`)
        const title = label && !new RegExp(`\\b${label.split(' ').at(-1)}\\b`, 'i').test(subject) ? `${subject} ${label}` : subject
        if (items.some((item) => item.date === date.dateKey && item.title === title)) continue
        items.push(
          buildItem(
            {
              key: `grid-${items.length}`,
              type,
              title,
              date,
              startTime: time?.startTime,
              endTime: time?.endTime,
              sourceText: [dateText, timeText, clean(part)].filter(Boolean).join(' · '),
              context: tableText,
            },
            { today, occupationType },
          ),
        )
      }
    }
  }
  return items.length ? { items } : null
}

// ------------------------------------------------------- tables as plain text

const PURE_TIME = /^\s*\d{1,2}[:.]\d{2}\s*(?:[ap]\.?\s?m\.?)?\s*$/i

/**
 * A table that is not a weekly timetable (an exam list, a deadline sheet) as lines
 * of text for `extractItems`: one row per line, separate start and end cells
 * joined as a range, merged cells written once.
 */
export function tableToText(rows, context = '') {
  const lines = rows
    .map((row) => {
      const cells = row.map(clean).filter((cell, index, all) => cell && cell !== all[index - 1])
      const parts = []
      for (const cell of cells) {
        if (PURE_TIME.test(cell) && PURE_TIME.test(parts.at(-1) ?? '')) parts[parts.length - 1] += ` – ${cell}`
        else parts.push(cell)
      }
      return parts.join(' ')
    })
    .filter(Boolean)

  const datedCount = lines.filter((line) => findExplicitDates(line, '2000-01-01').length).length
  const withContext = context && !findExplicitDates(context, '2000-01-01').length ? [context, ...lines] : lines
  // Several dated rows read as one table (the undated rows above give context);
  // a single dated row stands on its own so the header words don't join its title.
  return datedCount >= 2 ? withContext.join('\n') : withContext.join('\n\n')
}

// --------------------------------------------------------------------- main

/**
 * Weekly classes and dated items from a document's blocks.
 * @param {Array<{ kind: 'text', text: string } | { kind: 'table', rows: string[][] }>} blocks
 * @param {{ today: string, occupationType?: string }} options
 * @returns {{ classes: object[], coveredDays: number[], items: object[] }}
 */
export function analyseBlocks(blocks, { today, occupationType = 'student' }) {
  const slots = []
  const covered = new Set()
  const textParts = []
  const gridItems = []
  const headingItems = []
  const tables = blocks.map((block, index) => {
    if (block.kind !== 'table') return null
    const rows = block.rows.filter((row) => row.some((cell) => clean(cell)))
    const weekly = readWeeklyTable(rows)
    if (weekly) return { rows, weekly }
    const previous = blocks[index - 1]
    const context = previous?.kind === 'text' ? previous.text : ''
    return { rows, grid: readExamGrid(rows, { today, occupationType, context }) ?? readExamGrid(transpose(rows), { today, occupationType, context }) }
  })

  blocks.forEach((block, index) => {
    const table = tables[index]
    if (table?.weekly) {
      slots.push(...table.weekly.slots)
      table.weekly.coveredDays.forEach((day) => covered.add(day))
      return
    }
    if (table?.grid) {
      gridItems.push(...table.grid.items)
      return
    }
    if (table) {
      const previous = blocks[index - 1]
      const context = previous?.kind === 'text' ? clean(previous.text.split('\n').filter((line) => clean(line)).at(-1)) : ''
      textParts.push(tableToText(table.rows, context))
      return
    }
    // The heading of an exam grid: its date is when the sheet was issued (often with the
    // year cut off: "14 November 20."), not something to add.
    if (tables[index + 1]?.grid) {
      const isIssueDate = (item) => item.date < today || item.flags.some((flag) => flag.code === 'year-assumed')
      headingItems.push(...extractItems(block.text, { today, occupationType }).filter((item) => !isIssueDate(item)))
      return
    }

    const found = readLines(block.text)
    if (found) {
      slots.push(...found.slots)
      found.coveredDays.forEach((day) => covered.add(day))
      textParts.push(
        block.text
          .split('\n')
          .filter((_, lineIndex) => !found.usedLines.has(lineIndex))
          .join('\n'),
      )
    } else textParts.push(block.text)
  })

  const classes = groupSlots(slots)
  let items = extractItems(textParts.join('\n\n'), { today, occupationType })
  if (gridItems.length || headingItems.length) {
    items = [...headingItems, ...items, ...gridItems]
      .map((item, index) => ({ ...item, key: `item-${index}` }))
      .sort((a, b) => `${a.date} ${a.startTime ?? ''}`.localeCompare(`${b.date} ${b.startTime ?? ''}`))
  }
  // "Revised timetable from Monday" is about the classes, not an item for next Monday.
  if (classes.length) {
    items = items.filter((item) => !(item.flags.some((flag) => flag.code === 'relative-date') && TIMETABLE_WORDS.test(item.sourceText)))
  }
  return { classes, coveredDays: [...covered].sort((a, b) => a - b), items }
}

/** "Mon, Wed, Fri" */
export function formatDays(daysOfWeek) {
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const sorted = [...daysOfWeek].sort((a, b) => sortDay(a) - sortDay(b))
  if (sorted.length === 7) return 'Every day'
  if (sorted.length === 5 && WEEKDAYS.every((day) => sorted.includes(day))) return 'Mon–Fri'
  return sorted.map((day) => labels[day]).join(', ')
}

