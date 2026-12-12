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
 * Everything else (emails, exam tables, notices) goes to `extractItems`, which finds
 * exams, events and deadlines with dates.
 *
 * Class shape: { key, title, category, daysOfWeek, startTime, endTime, location, sourceText }
 */
import { extractItems, findExplicitDates, findLocation } from './capture.js'
import { minutesToTime, timeToMinutes } from './dates.js'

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

  blocks.forEach((block, index) => {
    if (block.kind === 'table') {
      const rows = block.rows.filter((row) => row.some((cell) => clean(cell)))
      const found = readWeeklyTable(rows)
      if (found) {
        slots.push(...found.slots)
        found.coveredDays.forEach((day) => covered.add(day))
        return
      }
      const previous = blocks[index - 1]
      const context = previous?.kind === 'text' ? clean(previous.text.split('\n').filter((line) => clean(line)).at(-1)) : ''
      textParts.push(tableToText(rows, context))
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

