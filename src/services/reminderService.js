import { buildReminders, getReminderSettings } from '../lib/reminders.js'
import { getSupabase } from './authService.js'
import { updateProfile } from './profileService.js'
import { getDeviceSubscription, toDeviceRow, unsubscribeDevice } from './pushService.js'
import { readAccountDb, watchDbWrites } from './storage.js'

/**
 * The account's side of reminders, in Supabase (supabase/schema.sql): which
 * devices get them (`save_push_subscription`, `forget_push_subscription`) and
 * the list of reminders to send (`set_my_reminders`), which a job sends when
 * due. The app never reads those tables; it only calls these functions.
 *
 * While signed in, `startReminders` keeps the online list in step with the
 * planner: a few seconds after each change (here or synced from another
 * device), when it starts, and every hour (so classes further ahead join the
 * list and finished ones leave). It only sends anything when the account has
 * reminders on, and only when the list changed since it last sent it.
 */

const UPLOAD_DELAY_MS = 3_000
const REFRESH_INTERVAL_MS = 60 * 60_000
const RETRY_DELAY_MS = 60_000
const REQUEST_TIMEOUT_MS = 10_000

/** The reminder tables or functions aren't in Supabase yet, or the job hasn't made its key. */
export class RemindersNotSetUpError extends Error {
  constructor(cause) {
    super('Reminders aren’t switched on for SatsOps yet.', { cause })
    this.name = 'RemindersNotSetUpError'
  }
}

const MISSING_CODES = new Set(['42883', 'PGRST202', 'PGRST205', '42P01'])

async function call(name, args) {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc(name, args).abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT_MS))
  if (error && MISSING_CODES.has(error.code)) throw new RemindersNotSetUpError(error)
  if (error) throw new Error(`We couldn’t reach SatsOps reminders: ${error.message}`, { cause: error })
  return data
}

/** The public key devices subscribe with. Throws RemindersNotSetUpError until the setup is done. */
export async function fetchPushPublicKey() {
  const key = await call('push_public_key')
  if (!key) throw new RemindersNotSetUpError()
  return key
}

/** Turn reminders on for this device (`{ endpoint, p256dh, auth }`). */
export function saveDevice({ endpoint, p256dh, auth }) {
  return call('save_push_subscription', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth })
}

/** Turn reminders off for a device. Resolves with how many of the account's devices still get them. */
export function forgetDevice(endpoint) {
  return call('forget_push_subscription', { p_endpoint: endpoint })
}

/** Ask for a test reminder on every device of the account. Resolves with how many devices get it. */
export function sendTestReminder() {
  return call('send_test_reminder')
}

// ---------------------------------------------------------------- the list

let session = null

function schedule(run, delay) {
  clearTimeout(run.timer)
  run.timer = setTimeout(() => upload(run), delay)
}

async function upload(run) {
  if (session !== run) return
  if (run.isUploading) {
    run.isDirty = true
    return
  }
  const planner = readAccountDb(run.accountId)
  const settings = getReminderSettings(planner?.profile)
  if (!planner || !settings.isOn) return
  const reminders = buildReminders(planner, settings, new Date())
  const fingerprint = JSON.stringify(reminders)
  if (fingerprint === run.lastSent) return

  run.isUploading = true
  try {
    await call('set_my_reminders', { p_items: reminders })
    if (session === run) run.lastSent = fingerprint
  } catch {
    if (session === run) schedule(run, RETRY_DELAY_MS) // offline or not set up: try again later
  } finally {
    run.isUploading = false
    if (session === run && run.isDirty) {
      run.isDirty = false
      schedule(run, UPLOAD_DELAY_MS)
    }
  }
}

/** Keep the account's reminders in step with its planner (signed in). */
export function startReminders(accountId) {
  if (session?.accountId === accountId) return
  stopReminders()
  const run = { accountId, timer: null, lastSent: null, isUploading: false, isDirty: false }
  session = run
  const stopWatching = watchDbWrites(({ accountId: written }) => {
    if (written === accountId) schedule(run, UPLOAD_DELAY_MS)
  })
  const interval = setInterval(() => upload(run), REFRESH_INTERVAL_MS)
  run.stop = () => {
    stopWatching()
    clearInterval(interval)
    clearTimeout(run.timer)
  }
  schedule(run, UPLOAD_DELAY_MS)
  // The device's subscription can change; keep the account's copy of it current.
  getDeviceSubscription()
    .then((subscription) => subscription && saveDevice(toDeviceRow(subscription)))
    .catch(() => {})
}

export function stopReminders() {
  session?.stop()
  session = null
}

/** Send the list now (after reminders were turned on, or a setting changed). */
export function refreshReminders() {
  if (!session) return
  session.lastSent = null
  schedule(session, 0)
}

/**
 * Stop reminders on this device (Turn off, or signing out): tells the account
 * first, then the browser. Resolves with how many of the account's devices
 * still get them, or null if this device had none.
 */
export async function forgetThisDevice() {
  const subscription = await getDeviceSubscription()
  if (!subscription) return null
  const remaining = await forgetDevice(subscription.endpoint)
  await unsubscribeDevice()
  return remaining
}

/**
 * Signing out took away the account's last device: note in its planner that
 * reminders are off, so its other devices stop sending the list. (In the app,
 * Settings does this through `setReminderSettings`.)
 */
export async function markRemindersOff(accountId) {
  const settings = getReminderSettings(readAccountDb(accountId)?.profile)
  if (settings.isOn) await updateProfile({ reminders: { ...settings, isOn: false } })
}
