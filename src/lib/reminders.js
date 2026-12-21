import { addDays, formatTime, toDateKey } from './dates.js'
import { getFixedEventsForDate } from './schedule.js'

/**
 * Reminders: a notification shortly before an exam, event or meeting (and,
 * when switched on, before each class). The app works out every reminder
 * from the planner and keeps the list online (`reminders` table); a job in
 * Supabase sends each one when it is due (supabase/functions/send-reminders).
 */

/** How long before the start a reminder can come, in minutes. */
export const REMINDER_LEAD_OPTIONS = Object.freeze([10, 15, 30, 60])
export const DEFAULT_REMINDER_LEAD = 30

/** How far ahead weekly classes get reminders. Each time SatsOps opens, the window moves on. */
export const CLASS_REMINDER_DAYS = 28

/** The most reminders kept online at once; the soonest are kept. */
export const MAX_REMINDERS = 300

/** Longest title and details sent with a reminder (the server refuses longer ones). */
const MAX_TITLE = 120
const MAX_BODY = 200

/**
 * The account's reminder choices, saved in the profile so every device shares them:
 * `isOn` (some device has reminders turned on), `leadMinutes` and `includeClasses`.
 */
export function getReminderSettings(profile) {
  const saved = profile?.reminders ?? {}
  return {
    isOn: saved.isOn === true,
    leadMinutes: REMINDER_LEAD_OPTIONS.includes(saved.leadMinutes) ? saved.leadMinutes : DEFAULT_REMINDER_LEAD,
    includeClasses: saved.includeClasses === true,
  }
}

/** 10 -> '10 minutes before', 60 -> '1 hour before' */
export function formatLead(minutes) {
  return minutes === 60 ? '1 hour before' : `${minutes} minutes before`
}

/** The moment `time` ('HH:mm') happens on `dateKey`, in this device's time zone. */
function atLocalTime(dateKey, time) {
  const [year, month, day] = dateKey.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(year, month - 1, day, hours, minutes)
}

const clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)

function describeTimes(startTime, endTime) {
  return endTime ? `${formatTime(startTime)} – ${formatTime(endTime)}` : formatTime(startTime)
}

function toReminder({ key, dateKey, startTime, endTime, title, kind, location }, leadMinutes) {
  const startsAt = atLocalTime(dateKey, startTime)
  const body = [kind, describeTimes(startTime, endTime), location].filter(Boolean).join(' · ')
  return {
    key,
    sendAt: new Date(startsAt.getTime() - leadMinutes * 60_000).toISOString(),
    startsAt: startsAt.toISOString(),
    title: clip(title, MAX_TITLE),
    body: clip(body, MAX_BODY),
    url: `schedule?view=day&date=${dateKey}`,
  }
}

const hasStartTime = (item) => typeof item.startTime === 'string' && /^\d{2}:\d{2}$/.test(item.startTime)

/**
 * Every reminder to keep online for `planner`, soonest first (at most
 * MAX_REMINDERS): one for each exam and event with a start time that hasn't
 * started by `now`, and, with `includeClasses`, one for each weekly class
 * session in the next CLASS_REMINDER_DAYS days. All-day items and tasks get
 * none. Each is `{ key, sendAt, startsAt, title, body, url }`: `key` is
 * `event:<id>@<date>` or `class:<id>@<date>`, the times are ISO instants
 * (`sendAt` is `leadMinutes` before the start), `body` holds the kind, times
 * and place, and `url` opens that day in My Schedule (relative to the app).
 */
export function buildReminders(planner, { leadMinutes = DEFAULT_REMINDER_LEAD, includeClasses = false } = {}, now = new Date()) {
  const today = toDateKey(now)
  const drafts = []

  for (const event of planner?.events ?? []) {
    if (!event?.id || !event.date || event.date < today || !hasStartTime(event)) continue
    drafts.push({
      key: `event:${event.id}@${event.date}`,
      dateKey: event.date,
      startTime: event.startTime,
      endTime: event.endTime,
      title: event.title || 'Event',
      kind: event.type === 'exam' ? 'Exam' : null,
      location: event.location,
    })
  }

  if (includeClasses) {
    const fixedEvents = (planner?.fixedEvents ?? []).filter((item) => item?.id && Array.isArray(item.daysOfWeek) && hasStartTime(item))
    for (let offset = 0; offset < CLASS_REMINDER_DAYS; offset += 1) {
      const dateKey = addDays(today, offset)
      for (const session of getFixedEventsForDate(fixedEvents, dateKey)) {
        drafts.push({
          key: `class:${session.id}@${dateKey}`,
          dateKey,
          startTime: session.startTime,
          endTime: session.endTime,
          title: session.title || 'Class',
          kind: null,
          location: session.location,
        })
      }
    }
  }

  return drafts
    .map((draft) => toReminder(draft, leadMinutes))
    .filter((reminder) => new Date(reminder.startsAt) > now)
    .sort((a, b) => a.sendAt.localeCompare(b.sendAt) || a.key.localeCompare(b.key))
    .slice(0, MAX_REMINDERS)
}

/**
 * What the Reminders card can offer on this device:
 * - 'unsupported'  this browser can't show notifications from a website
 * - 'home-screen'  iPhone or iPad: only SatsOps added to the Home Screen can get them
 * - 'blocked'      notifications for SatsOps were turned off in this browser
 * - 'off'          ready to turn on
 * - 'on'           this device gets reminders
 */
export function getReminderMode({ canPush, isIos, isStandalone, permission, isSubscribed }) {
  if (!canPush) return isIos && !isStandalone ? 'home-screen' : 'unsupported'
  if (permission === 'denied') return 'blocked'
  return isSubscribed && permission === 'granted' ? 'on' : 'off'
}
