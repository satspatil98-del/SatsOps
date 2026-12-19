/**
 * Smart Capture v1: turn text read from a photo or screenshot (emails, notices,
 * timetables) into draft items the user reviews before saving.
 *
 * Pure and rule-based. Phase 7 can swap in an AI extractor that returns the
 * same item shape, so the review UI does not change.
 *
 * Item shape:
 * {
 *   key, type: 'exam' | 'event' | 'task', title, date: 'YYYY-MM-DD',
 *   startTime: 'HH:mm' | null, endTime: 'HH:mm' | null, location: string | null,
 *   priority: 1–4, category, estimatedMinutes, flags: [{ field, message }], sourceText
 * }
 */
import { addDays, diffInDays, formatLongDate, getDayOfWeek } from './dates.js'

// ---------------------------------------------------------------- patterns

const MONTH_INDEX = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
}
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?![a-z])\\.?'
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

const DATE_PATTERNS = [
  // 2026-12-18
  { kind: 'iso', regex: /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/gi },
  // 18th December 2026 · 18 Dec · 18-Dec-2026 · 18th of December
  {
    kind: 'day-month',
    regex: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?[\\s\\-]+${MONTH}(?:[\\s,\\-]+(\\d{4}))?`, 'gi'),
  },
  // December 18, 2026 · Dec 18
  {
    kind: 'month-day',
    regex: new RegExp(`${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:])(?:,?\\s+(\\d{4}))?`, 'gi'),
  },
  // 18/12/2026 · 18-12-26 · 18.12.2026 (day first) · 18/12 (slash only, so "1-2 pm" isn't a date)
  { kind: 'numeric', regex: /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b|\b(\d{1,2})\/(\d{1,2})\b(?!\/)/gi },
]

const RELATIVE_PATTERN = new RegExp(
  `\\b(day after tomorrow|today|tonight|tomorrow|(?:(next|this|coming)\\s+)?(${WEEKDAYS.join('|')}))\\b`,
  'gi',
)

const MERIDIEM = '(a\\.?\\s?m\\.?|p\\.?\\s?m\\.?)'
const TIME_RANGE = new RegExp(
  `\\b(\\d{1,2})(?:[:.](\\d{2}))?\\s*${MERIDIEM}?\\s*(?:-|–|—|to|till|until)\\s*(\\d{1,2})(?:[:.](\\d{2}))?\\s*${MERIDIEM}?(?![\\w])`,
  'i',
)
const TIME_12H = new RegExp(`\\b(\\d{1,2})(?:[:.](\\d{2}))?\\s*${MERIDIEM}(?![a-z])`, 'i')
const TIME_24H = /\b([01]?\d|2[0-3]):([0-5]\d)\b/

// The value ends at the next "Label:" ("Venue: 312 Dress code: …") or a bracket, as well as at punctuation.
const LABELLED_LOCATION = /\b(?:venue|location|place)\s*[:-]\s*([^,.;|()]+?)(?=\s+(?:time|date|on|from|between|reporting)\b|\s+[a-z][\w-]*(?:\s+[a-z][\w-]*)?\s*:|[,.;|()]|$)/i
const LOCATION = /\b((?:examination|exam|seminar|lecture|main)\s+hall\s*(?:no\.?\s*)?[a-z0-9]{0,3}\b|hall\s*(?:no\.?\s*)?[a-z0-9]{1,3}\b|room\s*(?:no\.?\s*)?[a-z]?-?\d{1,4}[a-z]?\b|(?:computer\s+)?lab(?:oratory)?\s*(?:no\.?\s*)?\d{1,3}\b|auditorium|conference room\s*\w*|zoom|google meet|ms teams|microsoft teams)/i

const EXAM_WORDS = /\b(mid[\s-]?term|end[\s-]?term|final|internal|semester|unit)?\s*(exam(?:ination)?s?|test|quiz|viva(?:[\s-]voce)?)\b/i
const DEADLINE_WORDS = /\b(submit|submission|deadline|due|last date|hand in|upload)\b/i
const EVENT_WORDS = /\b(meeting|interview|session|webinar|workshop|seminar|presentation|lecture|class|ceremony|fest|orientation|call|briefing|event|talk|ppt|conclave|summit|panel|hackathon|competition|convocation|appointment|rehearsal|drive|fair)\b/i
const PLACEMENT_WORDS = /\b(placement|interview|recruit|recruitment|internship|ppo|company|hr round|aptitude|gd|group discussion)\b/i
const HEADER_LINE = /^\s*(sent|received|on .+ wrote)\s*[:]/i
const DATE_HEADER_LINE = /^\s*date\s*:/i
const RELATIVE_AGE = /\(\d+\s+(?:days?|hours?|minutes?)\s+ago\)/i
const HEADER_NOISE = /^\s*(from|to|cc|bcc)\s*:/i
const SUBJECT_LINE = /^\s*(?:subject|subj|re)\s*:\s*(.+)$/i
/** A phone's status bar at the top of a screenshot: the clock, then icons read as stray marks ("9:41 © ul @"). */
const STATUS_BAR = /^\s*\d{1,2}[:.]\d{2}(?!\s*(?:a\.?\s?m|p\.?\s?m)\b)((?:\s+\S{1,6}){0,8})\s*$/i

function isStatusBar(line) {
  const match = line.match(STATUS_BAR)
  return Boolean(match) && (!match[1].trim() || /[^\p{L}\p{N}\s]/u.test(match[1]))
}
/** A line that adds a detail to an item ("Reporting time: …"), not an item of its own. */
const DETAIL_LINE = /^\s*(?:reporting|report(?:ing)?\s+(?:time|at|by)|arrival|entry|gates?\s+open|time|timings?|venue)\b[^:]{0,15}:/i
/** A raised "th" read as a mark ("19™", "19\"", "19!\"") before a month. */
const RAISED_ORDINAL = new RegExp(`\\b(\\d{1,2})\\s?(?:[!"'*^°º™%]{1,3}\\s*(?:st|nd|rd|th)?|\\s(?:st|nd|rd|th))\\s*(?=${MONTH})`, 'gi')

/** Greetings and "please note" openings. */
const OPENING_FILLER = [
  /\b(dear (students|all|team|sir|madam|candidates?)[,!]?)/gi,
  /\b(this is to (inform|notify|remind) (you|all( students)?)( that)?)/gi,
  /\b(please (note|be informed|be advised)( that)?)/gi,
  /\b(kindly note( that)?)/gi,
  /\b(you are (requested|required|informed) to)/gi,
]
const FILLER = [
  ...OPENING_FILLER,
  /\b(will be (held|conducted|scheduled)|is (scheduled|planned)|has been (scheduled|rescheduled))\b/gi,
  /\b(on|from|at|by|before|between|in)\s*$/gi,
  /\s+(?:is|are|will be)\s*$/gi,
]
/** Labels of a notice's other details ("Dress code: …"): a title ends where one starts. */
const OTHER_DETAIL = /\s(?:dress\s+code|reporting(?:\s+time)?|contact|note|nb|instructions?|eligibility|duration|mode|agenda|speakers?|attendance|rsvp|fees?|batch|carry|bring|requirements?|(?:registration|nomination|meeting|joining)\s+link)\s*:/i

// ----------------------------------------------------------------- helpers

const pad = (value) => String(value).padStart(2, '0')

function isValidDate(year, monthIndex, day) {
  const date = new Date(year, monthIndex, day)
  return date.getFullYear() === year && date.getMonth() === monthIndex && date.getDate() === day
}

function normaliseText(raw) {
  return raw
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\r/g, '')
    .replace(RAISED_ORDINAL, '$1 ')
}

/** Replace a matched range with spaces so later patterns ignore it. */
function mask(text, start, length) {
  return text.slice(0, start) + ' '.repeat(length) + text.slice(start + length)
}

function toTitleCase(text) {
  return text
    .toLowerCase()
    .replace(/\b([a-z])/g, (letter) => letter.toUpperCase())
    .replace(/\b(Of|And|In|For|The|To)\b/g, (word) => word.toLowerCase())
    .replace(/^./, (letter) => letter.toUpperCase())
}

function capitaliseFirst(text) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function tidy(text) {
  return text
    .replace(/\(\s*[,.;:]*\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/^[\s,.;:–—-]+|[\s,.;:–—-]+$/g, '')
    .trim()
}

function truncateWords(text, max = 70) {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  return `${cut.slice(0, cut.lastIndexOf(' ') > 30 ? cut.lastIndexOf(' ') : max).trim()}…`
}

// ------------------------------------------------------------------- dates

/**
 * All explicit dates in `text`, in reading order.
 * @returns {Array<{ index, length, dateKey, flags: string[] }>}
 */
export function findExplicitDates(text, referenceKey) {
  const found = []
  const [refYear] = referenceKey.split('-').map(Number)

  const push = (match, year, monthIndex, day, flags) => {
    if (!isValidDate(year, monthIndex, day)) return
    if (found.some((item) => match.index < item.index + item.length && item.index < match.index + match[0].length)) return
    found.push({ index: match.index, length: match[0].length, dateKey: `${year}-${pad(monthIndex + 1)}-${pad(day)}`, flags })
  }

  /** Year-less dates resolve to the next occurrence (allowing a month of recent past). */
  const inferYear = (monthIndex, day) => {
    const candidate = `${refYear}-${pad(monthIndex + 1)}-${pad(day)}`
    return diffInDays(referenceKey, candidate) < -30 ? refYear + 1 : refYear
  }
  const fullYear = (value) => (value.length === 2 ? 2000 + Number(value) : Number(value))

  for (const { kind, regex } of DATE_PATTERNS) {
    regex.lastIndex = 0
    for (const match of text.matchAll(regex)) {
      if (kind === 'iso') {
        push(match, Number(match[1]), Number(match[2]) - 1, Number(match[3]), [])
      } else if (kind === 'day-month' || kind === 'month-day') {
        const [dayText, monthText, yearText] =
          kind === 'day-month' ? [match[1], match[2], match[3]] : [match[2], match[1], match[3]]
        // "may" as an ordinary word (lower case) is not a month.
        if (monthText.toLowerCase() === 'may' && monthText === 'may' && kind === 'month-day') continue
        const monthIndex = MONTH_INDEX[monthText.slice(0, 3).toLowerCase()]
        const day = Number(dayText)
        const year = yearText ? Number(yearText) : inferYear(monthIndex, day)
        push(match, year, monthIndex, day, yearText ? [] : ['year-assumed'])
      } else {
        const hasYear = match[3] !== undefined
        const day = Number(hasYear ? match[1] : match[4])
        const month = Number(hasYear ? match[2] : match[5])
        const year = hasYear ? fullYear(match[3]) : inferYear(month - 1, day)
        const flags = []
        if (!hasYear) flags.push('year-assumed')
        if (day <= 12 && month <= 12 && day !== month) flags.push('day-month-order')
        push(match, year, month - 1, day, flags)
      }
    }
  }
  return found.sort((a, b) => a.index - b.index)
}

/** Relative dates ("tomorrow", "next Friday") resolved against `referenceKey`. */
export function findRelativeDates(text, referenceKey) {
  const found = []
  RELATIVE_PATTERN.lastIndex = 0
  for (const match of text.matchAll(RELATIVE_PATTERN)) {
    const phrase = match[1].toLowerCase()
    let dateKey
    if (phrase === 'today' || phrase === 'tonight') dateKey = referenceKey
    else if (phrase === 'tomorrow') dateKey = addDays(referenceKey, 1)
    else if (phrase === 'day after tomorrow') dateKey = addDays(referenceKey, 2)
    else {
      const target = WEEKDAYS.indexOf(match[3].toLowerCase())
      let delta = (target - getDayOfWeek(referenceKey) + 7) % 7
      if (delta === 0 && match[2]?.toLowerCase() !== 'this') delta = 7
      dateKey = addDays(referenceKey, delta)
    }
    found.push({ index: match.index, length: match[0].length, dateKey, flags: ['relative-date'], phrase })
  }
  return found
}

/**
 * Indices of email header lines (Sent:, Received:, "(2 days ago)", and Date: inside
 * a From/To/Subject header block). A notice's own "Date:" line is not a header.
 */
function findHeaderLineIndices(lines) {
  const firstBlank = lines.findIndex((line) => line.trim() === '')
  const headerBlockEnd = firstBlank === -1 ? lines.length : firstBlank
  const headerBlock = lines.slice(0, headerBlockEnd)
  const isEmailHeader = headerBlock.some((line) => HEADER_NOISE.test(line) || SUBJECT_LINE.test(line))
  const indices = new Set()
  lines.forEach((line, index) => {
    if (HEADER_LINE.test(line) || RELATIVE_AGE.test(line)) indices.add(index)
    if (isEmailHeader && index < headerBlockEnd && DATE_HEADER_LINE.test(line)) indices.add(index)
  })
  return indices
}

/** The email's sent date, if the screenshot shows one; relative dates are read from it. */
export function findReferenceDate(lines, fallbackKey) {
  const headers = findHeaderLineIndices(lines)
  for (const [index, line] of lines.entries()) {
    if (headers.has(index)) {
      const [date] = findExplicitDates(line, fallbackKey)
      if (date) return date.dateKey
    }
  }
  return fallbackKey
}

// ------------------------------------------------------------------- times

function to24h(hourText, minuteText, meridiem) {
  let hour = Number(hourText)
  const minutes = Number(minuteText ?? 0)
  if (minutes > 59 || hour > 23) return null
  if (meridiem) {
    if (hour < 1 || hour > 12) return null
    const isPm = meridiem.toLowerCase().startsWith('p')
    if (isPm && hour !== 12) hour += 12
    if (!isPm && hour === 12) hour = 0
  }
  return { hour, minutes }
}

const formatHm = ({ hour, minutes }) => `${pad(hour)}:${pad(minutes)}`

/** First time or time range in `text`. @returns {{ startTime, endTime } | null} */
export function findTimes(text) {
  const range = text.match(TIME_RANGE)
  if (range) {
    const [, h1, m1, mer1, h2, m2, mer2] = range
    const isClockRange = Boolean(mer1 || mer2) || (m1 !== undefined && m2 !== undefined && range[0].includes(':'))
    if (isClockRange) {
      const end = to24h(h2, m2, mer2)
      let start = to24h(h1, m1, mer1 ?? mer2)
      if (start && end && !mer1 && mer2 && start.hour * 60 + start.minutes >= end.hour * 60 + end.minutes) {
        start = to24h(h1, m1, mer2.toLowerCase().startsWith('p') ? 'am' : 'pm')
      }
      if (start && end && start.hour * 60 + start.minutes < end.hour * 60 + end.minutes) {
        return { startTime: formatHm(start), endTime: formatHm(end) }
      }
    }
  }
  const twelve = text.match(TIME_12H)
  if (twelve) {
    const time = to24h(twelve[1], twelve[2], twelve[3])
    if (time) return { startTime: formatHm(time), endTime: null }
  }
  const twentyFour = text.match(TIME_24H)
  if (twentyFour) return { startTime: `${pad(Number(twentyFour[1]))}:${twentyFour[2]}`, endTime: null }
  return null
}

// ---------------------------------------------------------- other details

export function findLocation(text) {
  const labelled = text.match(LABELLED_LOCATION)
  if (labelled) return tidy(labelled[1])
  const unlabelled = text.match(LOCATION)
  if (!unlabelled) return null
  const value = tidy(unlabelled[1])
  return /zoom|meet|teams/i.test(value) ? toTitleCase(value) : toTitleCase(value).replace(/\b([a-z])$/i, (c) => c.toUpperCase())
}

/** Exam, task or event, from the words used. */
export function detectType(text) {
  return findTypeWord(text) ?? 'task'
}

function findTypeWord(text) {
  if (EXAM_WORDS.test(text)) return 'exam'
  if (DEADLINE_WORDS.test(text)) return 'task'
  if (EVENT_WORDS.test(text)) return 'event'
  return null
}

/**
 * The sentence or bracket a date sits in: "A talk on 19 December (deadline to
 * sign up: 18 December)" is an event on the 19th and a deadline on the 18th.
 */
function clauseAround(text, index, length) {
  const boundary = /[.;!?](?=\s|$)|[()]/g
  let start = 0
  let end = text.length
  for (const match of text.matchAll(boundary)) {
    if (match.index < index) start = match.index + 1
    else if (match.index >= index + length) {
      end = match.index
      break
    }
  }
  return text.slice(start, end)
}

/** "mid-term exam", "quiz", "viva" … from the exam keyword match. */
export function examLabel(text) {
  const match = text.match(EXAM_WORDS)
  if (!match) return 'exam'
  const qualifier = match[1] ? match[1].toLowerCase().replace(/\s+/, '-') : ''
  const noun = match[2].toLowerCase().replace(/^examinations?$|^exams$/, 'exam').replace(/viva[\s-]voce/, 'viva')
  return qualifier ? `${qualifier} ${noun}` : noun
}

const CAPITALISED_WORD = /^(?:[A-Z][A-Za-z&'-]*|&|and|of|for|in|II|III|IV|[A-Z]{2,})$/
const STOP_WORDS = new Set(['The', 'This', 'Dear', 'Please', 'Kindly', 'All', 'Your', 'Our', 'Students', 'Exam', 'Examination', 'Test', 'Quiz', 'Date', 'Time', 'Venue', 'Subject', 'Reminder', 'Important', 'Notice', 'Mid-term', 'End-term', 'Final', 'We', 'I', 'You', 'They', 'It', 'He', 'She'])

/** Consecutive capitalised words (a course or company name) starting at a word index. */
function collectName(words, startIndex, direction = 1) {
  const collected = []
  for (let index = startIndex; index >= 0 && index < words.length; index += direction) {
    const word = words[index].replace(/[,.;:()]+$/g, '')
    if (!CAPITALISED_WORD.test(word) || STOP_WORDS.has(word) || /^\d/.test(word)) break
    collected.push(word)
    if (collected.length >= 5 || /[,.;:]$/.test(words[index])) break
  }
  const ordered = direction === 1 ? collected : collected.reverse()
  while (ordered.length && /^(and|of|for|in|&)$/.test(ordered[0])) ordered.shift()
  while (ordered.length && /^(and|of|for|in|&)$/.test(ordered.at(-1))) ordered.pop()
  return ordered.join(' ')
}

/** Course/subject name near an exam keyword: "exam for Corporate Finance" or "Corporate Finance exam". */
function findCourseName(text) {
  const match = text.match(EXAM_WORDS)
  if (!match) return ''
  const toWords = (part) => part.trim().split(/\s+/).filter((word) => /[A-Za-z0-9&]/.test(word))
  const before = toWords(text.slice(0, match.index))
  const after = toWords(text.slice(match.index + match[0].length))
  if (/^(for|of|in|on)$/i.test(after[0] ?? '')) {
    const startAt = /^(the|course)$/i.test(after[1] ?? '') ? 2 : 1
    const name = collectName(after, startAt)
    if (name) return name
  }
  return collectName(before, before.length - 1, -1)
}

function stripFiller(text, patterns = FILLER) {
  let result = text
  for (const pattern of patterns) result = result.replace(pattern, ' ')
  return tidy(result)
}

/** Remove a leading/trailing exam phrase so table rows like "Corporate Finance" stay clean. */
function cleanSubject(subject) {
  return tidy(subject.replace(/^(re|fwd?|fw|reminder|important|notice|urgent)\s*:\s*/gi, '').replace(/^(re|fwd?)\s*:\s*/gi, ''))
}

const PARTICIPLE_TO_VERB = {
  submitted: 'Submit',
  uploaded: 'Upload',
  completed: 'Complete',
  collected: 'Collect',
  sent: 'Send',
  emailed: 'Email',
  paid: 'Pay',
  returned: 'Return',
  signed: 'Sign',
  'filled in': 'Fill in',
  filled: 'Fill in',
  'handed in': 'Hand in',
  shared: 'Share',
  booked: 'Book',
  renewed: 'Renew',
}
/** "The project report must be submitted by …" → object + participle. */
const PASSIVE_TASK = new RegExp(
  `^(?:the\\s+|your\\s+|all\\s+)?(.{3,60}?)\\s+(?:must|should|has to|have to|needs? to|is to|are to|can|will|may)\\s+be\\s+(${Object.keys(PARTICIPLE_TO_VERB).join('|').replaceAll(' ', '\\s+')})\\b`,
  'i',
)

const HOST_VERB = '(?:conduct|hold|host|organi[sz]e|arrange|run)'
/** "Northwind will conduct a Guest Talk on …" */
const WILL_HOST = new RegExp(
  `\\b(?:will|shall|is going to|is set to)\\s+${HOST_VERB}\\s+(?:a|an|the|its|their|our|his|her)?\\s*(.{3,60}?)(?=\\s+(?:on|at|for|in|from|between|with|via|today|tomorrow)\\b|[,.;(]|\\s*$)`,
  'i',
)
/** "A Guest Talk will be conducted by Northwind on …" */
const HOSTED_BY = /^(?:a|an|the)?\s*(.{3,60}?)\s+(?:will|shall)\s+be\s+(?:conducted|held|hosted|organi[sz]ed|arranged|run)\s+by\s+(.{2,40}?)(?=\s+(?:on|at|in|from|for|between)\b|[,.;(]|\s*$)/i

/** The event and who runs it, from a sentence like "X will conduct a Y" or "A Y will be held by X". */
function findHostedEvent(text) {
  const active = text.match(WILL_HOST)
  if (active) {
    const before = text.slice(0, active.index).trim().split(/\s+/).filter(Boolean)
    return joinHost(collectName(before, before.length - 1, -1), tidy(active[1]))
  }
  const passive = text.match(HOSTED_BY)
  if (passive) return joinHost(collectName(tidy(passive[2]).split(/\s+/), 0), tidy(passive[1]))
  return ''
}

function joinHost(host, name) {
  if (!name) return ''
  if (!host || name.toLowerCase().includes(host.toLowerCase())) return capitaliseFirst(name)
  return `${host} ${name}`
}

/** A form to fill in: "Fill in form", "fill the form", "complete the form". */
const FILL_FORM = /^(?:please\s+)?(?:fill(?:\s+(?:in|out|up))?|complete)\s+(?:the\s+|this\s+)?form$/i

/**
 * A labelled line ("Nomination Link: Fill in form") as a to-do: "Fill in the
 * nomination form". Other labels keep their words: "Registration: Pay the fee".
 */
function labelledTask(text) {
  const match = text.match(/^([A-Za-z][A-Za-z ]{1,30}?)\s*:\s*(.+)$/)
  if (!match) return ''
  const label = tidy(match[1].replace(/\s+(?:link|url|form|details)$/i, ''))
  const value = tidy(match[2])
  if (!label || !value) return ''
  if (FILL_FORM.test(value)) return `Fill in the ${label.toLowerCase()} form`
  return `${capitaliseFirst(label)}: ${value}`
}

function buildTitle({ type, segmentText, maskedText, subject, header }) {
  if (type === 'exam') {
    const course = findCourseName(segmentText) || findCourseName(`${header} ${segmentText}`)
    const label = examLabel(EXAM_WORDS.test(segmentText) ? segmentText : header)
    if (course) return `${course} ${label}`
    const rowName = tidy(stripFiller(maskedText).replace(EXAM_WORDS, ''))
    if (rowName && rowName.length <= 50 && /^[A-Z]/.test(rowName)) return `${rowName} ${label}`
    if (subject) return capitaliseFirst(cleanSubject(subject))
    return capitaliseFirst(label)
  }

  if (type === 'event') {
    const hosted = findHostedEvent(stripFiller(maskedText, OPENING_FILLER))
    if (hosted) return truncateWords(hosted)
  }

  if (type === 'task') {
    const deadline = maskedText.match(
      /\b(?:submit|submission of|hand in|upload)\s+(?:the\s+|your\s+)?(.{3,60}?)(?=\s+(?:by|before|on|is|due|latest)\b|[,.;]|$)/i,
    )
    if (deadline) return capitaliseFirst(`Submit ${tidy(deadline[1])}`)
    const passive = maskedText.match(PASSIVE_TASK)
    if (passive) {
      const object = tidy(passive[1]).replace(/^[A-Z](?=[a-z]*\s+[a-z])/, (letter) => letter.toLowerCase())
      return `${PARTICIPLE_TO_VERB[passive[2].toLowerCase().replace(/\s+/g, ' ')]} ${object}`
    }
    const labelled = !subject && labelledTask(stripFiller(maskedText))
    if (labelled) return truncateWords(labelled)
  }

  if (subject) return truncateWords(capitaliseFirst(cleanSubject(subject)))
  const cleaned = stripFiller(maskedText)
  return cleaned ? truncateWords(capitaliseFirst(cleaned)) : 'Untitled item'
}

function suggestPriority(type, daysAway) {
  if (type === 'exam') return daysAway <= 7 ? 1 : 2
  if (type === 'event') return 3
  if (daysAway <= 2) return 1
  if (daysAway <= 7) return 2
  return 3
}

function suggestCategory(type, text, occupationType) {
  if (PLACEMENT_WORDS.test(text)) return 'Placements'
  if (type === 'exam') return 'Academics'
  if (occupationType === 'student') return 'Academics'
  if (occupationType === 'professional') return 'Work'
  return 'Personal'
}

const FLAG_MESSAGES = {
  'year-assumed': (item) => `No year was shown, so ${formatLongDate(item.date)} ${item.date.slice(0, 4)} was assumed.`,
  'day-month-order': (item) => `Read as day/month: ${formatLongDate(item.date)}. Check it isn’t the other way round.`,
  'relative-date': (item) => `Worked out from a relative date as ${formatLongDate(item.date)}.`,
  'past-date': () => 'This date has already passed.',
  'no-time': () => 'No time was found. Add one if you know it.',
  'unread-date': (item) => `This row’s date couldn’t be read, so ${formatLongDate(item.date)} from the row above was used. Check it.`,
  'weekday-mismatch': (item) => `The weekday shown doesn’t match ${formatLongDate(item.date)}. Check the date.`,
}

/**
 * One found item in the shape the review uses, with a suggested priority and
 * category, and flags for anything the user should check.
 * @param {{ key: string, type: string, title: string, date: { dateKey: string, flags: string[] },
 *   startTime?: string | null, endTime?: string | null, location?: string | null, sourceText: string, context?: string }} found
 * @param {{ today: string, occupationType?: string }} options
 */
export function buildItem(found, { today, occupationType = 'student' }) {
  const { key, type, title, date, startTime = null, endTime = null, location = null, sourceText, context = '' } = found
  const daysAway = diffInDays(today, date.dateKey)
  const item = {
    key,
    type,
    title,
    date: date.dateKey,
    startTime: startTime ?? null,
    endTime: endTime ?? null,
    location: location ?? null,
    priority: suggestPriority(type, daysAway),
    category: suggestCategory(type, `${context} ${title}`, occupationType),
    estimatedMinutes: type === 'task' ? 30 : null,
    sourceText,
    flags: [],
  }
  const flagKeys = [...date.flags]
  if (daysAway < 0) flagKeys.push('past-date')
  if (type !== 'task' && !item.startTime) flagKeys.push('no-time')
  item.flags = flagKeys.map((flag) => ({
    field: flag === 'no-time' ? 'time' : 'date',
    code: flag,
    message: FLAG_MESSAGES[flag](item),
  }))
  return item
}

// -------------------------------------------------------------- segmenting

/** Split text into segments that each describe (at most) one dated item. */
function segmentText(lines) {
  const paragraphs = []
  let current = []
  for (const line of lines) {
    if (line.trim() === '') {
      if (current.length) paragraphs.push(current)
      current = []
    } else current.push(line)
  }
  if (current.length) paragraphs.push(current)

  const segments = []
  for (const paragraph of paragraphs) {
    const joined = paragraph.join(' ')
    const dateCount = findExplicitDates(joined, '2000-01-01').length
    if (dateCount <= 1) {
      segments.push({ text: joined, header: '' })
      continue
    }
    const sentences = joined.split(/(?<=[.;!?])\s+(?=[A-Z])/)
    if (sentences.every((sentence) => findExplicitDates(sentence, '2000-01-01').length <= 1)) {
      segments.push(...sentences.map((text) => ({ text, header: '' })))
      continue
    }
    // Table-like: one dated row per line; undated lines before the first row form a header.
    let header = ''
    let row = null
    for (const line of paragraph) {
      const hasDate = findExplicitDates(line, '2000-01-01').length > 0
      if (hasDate) {
        if (row) segments.push(row)
        row = { text: line, header }
      } else if (row) row.text += ` ${line}`
      else header = `${header} ${line}`.trim()
    }
    if (row) segments.push(row)
  }
  return segments
}

// -------------------------------------------------------------------- main

/**
 * Extract draft items from OCR text.
 * @param {string} rawText
 * @param {{ today: string, occupationType?: string }} options
 */
export function extractItems(rawText, { today, occupationType = 'student' }) {
  const allLines = normaliseText(rawText ?? '').split('\n')
  // A screenshot's status bar ("9:34 …") is not a time for any item.
  const firstLine = allLines.findIndex((line) => line.trim() !== '')
  if (firstLine !== -1 && isStatusBar(allLines[firstLine]) && !findExplicitDates(allLines[firstLine], today).length) {
    allLines[firstLine] = ''
  }
  const referenceKey = findReferenceDate(allLines, today)
  const subjectLine = allLines.map((line) => line.match(SUBJECT_LINE)).find(Boolean)
  const subject = subjectLine ? subjectLine[1].trim() : ''

  // Email headers aren't items, and the subject is used for titles instead.
  const headerIndices = findHeaderLineIndices(allLines)
  const contentLines = allLines.filter(
    (line, index) => !headerIndices.has(index) && !HEADER_NOISE.test(line) && !SUBJECT_LINE.test(line),
  )

  const segments = segmentText(contentLines)
  const items = []

  for (const segment of segments) {
    const explicit = findExplicitDates(segment.text, referenceKey)
    const dates = explicit.length ? explicit : findRelativeDates(segment.text, referenceKey)
    if (!dates.length) continue

    const [date] = dates
    // "Reporting time: 19 December, 10:30" adds to the item already found for that day.
    if (DETAIL_LINE.test(segment.text) && items.some((item) => item.date === date.dateKey)) continue
    let maskedText = segment.text
    for (const found of [...explicit, ...findRelativeDates(segment.text, referenceKey)]) {
      maskedText = mask(maskedText, found.index, found.length)
    }
    // A bracket about another date ("(sign up by 16 December)") is not part of this item's name.
    for (const bracket of segment.text.matchAll(/\([^()]*\)/g)) {
      const holdsDate = date.index >= bracket.index && date.index < bracket.index + bracket[0].length
      if (!holdsDate && (findExplicitDates(bracket[0], referenceKey).length || DEADLINE_WORDS.test(bracket[0]))) {
        maskedText = mask(maskedText, bracket.index, bracket[0].length)
      }
    }
    // Also hide weekday names next to explicit dates ("Friday, 18 December").
    maskedText = maskedText.replace(new RegExp(`\\b(${WEEKDAYS.join('|')}|mon|tue|wed|thu|fri|sat|sun)\\b,?`, 'gi'), ' ')

    const times = findTimes(maskedText)
    let titleSource = maskedText
    const timeMatch = maskedText.match(TIME_RANGE) ?? maskedText.match(TIME_12H) ?? maskedText.match(TIME_24H)
    if (times && timeMatch) titleSource = mask(titleSource, timeMatch.index, timeMatch[0].length)

    const location = findLocation(segment.text)
    const locationMatch = location && titleSource.toLowerCase().indexOf(location.toLowerCase())
    if (location && locationMatch >= 0) titleSource = mask(titleSource, locationMatch, location.length)
    const otherDetail = titleSource.search(OTHER_DETAIL)
    if (otherDetail > 0) titleSource = titleSource.slice(0, otherDetail)
    titleSource = titleSource
      .replace(/\b(?:date|time|venue|location|place|day|deadline|due date|last date)\s*[:-]/gi, ' ')
      .replace(/\bat\s+$/i, '')

    // "Exam Hall A" is a place, not a sign that the item is an exam.
    const placeAt = location ? segment.text.toLowerCase().indexOf(location.toLowerCase()) : -1
    const textWithoutPlace = placeAt >= 0 ? mask(segment.text, placeAt, location.length) : segment.text
    const contextText = `${segment.header} ${textWithoutPlace}`
    // The words next to the date decide first; then the rest of the segment and its header.
    const clause = clauseAround(segment.text, date.index, date.length)
    const clauseAt = placeAt >= 0 ? clause.toLowerCase().indexOf(location.toLowerCase()) : -1
    const type = findTypeWord(clauseAt >= 0 ? mask(clause, clauseAt, location.length) : clause) ?? detectType(contextText)
    const onlyItem = segments.filter((candidate) => findExplicitDates(candidate.text, referenceKey).length || findRelativeDates(candidate.text, referenceKey).length).length === 1
    const title = buildTitle({
      type,
      segmentText: textWithoutPlace,
      maskedText: tidy(titleSource),
      subject: onlyItem ? subject : '',
      header: segment.header,
    })

    const item = buildItem(
      {
        key: `${date.dateKey}-${items.length}`,
        type,
        title,
        date,
        startTime: times?.startTime,
        endTime: times?.endTime,
        location,
        sourceText: tidy(segment.text),
        context: `${subject} ${contextText}`,
      },
      { today, occupationType },
    )

    const isDuplicate = items.some((existing) => existing.date === item.date && existing.title === item.title)
    if (!isDuplicate) items.push(item)
  }

  return items
}

/** Revision sessions before an exam: 5, 3 and 1 day(s) before, skipping dates already past. */
export function buildRevisionDates(examDate, today) {
  return [5, 3, 1].map((daysBefore) => addDays(examDate, -daysBefore)).filter((dateKey) => dateKey >= today)
}

