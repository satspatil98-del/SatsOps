import { fromProfileRow, toProfileRow } from '../lib/account.js'
import { toFeedbackRow } from '../lib/feedback.js'
import { getSupabase } from './authService.js'

/**
 * The shared tables in Supabase: `profiles` (one row per account) and
 * `feedback`. Row-Level Security lets people read and change only their own
 * profile, and send feedback without reading anyone else's (supabase/schema.sql).
 */

const fail = (action, error) => {
  throw new Error(`We couldn’t ${action}: ${error.message}`, { cause: error })
}

/** The saved profile details for this account, or null if there are none yet. */
export async function fetchAccountProfile(accountId) {
  const supabase = await getSupabase()
  const { data, error } = await supabase.from('profiles').select('*').eq('id', accountId).maybeSingle()
  if (error) fail('load your profile', error)
  return fromProfileRow(data)
}

/** Create or update this account's profile from the first-sign-in form. */
export async function saveAccountProfile(account, details) {
  const supabase = await getSupabase()
  const row = toProfileRow(account, details, { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
  const { error } = await supabase.from('profiles').upsert(row, { onConflict: 'id' })
  if (error) fail('save your profile', error)
}

/** Note that this account opened the app now (so the owner can see who is testing). */
export async function recordVisit(accountId) {
  const supabase = await getSupabase()
  const { error } = await supabase
    .from('profiles')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('id', accountId)
  if (error) fail('record your visit', error)
}

/**
 * Delete the signed-in account for good: the login, and with it the profile,
 * planner and feedback (`delete_my_account` in supabase/schema.sql).
 */
export async function deleteAccount() {
  const supabase = await getSupabase()
  const { error } = await supabase.rpc('delete_my_account')
  if (error?.code === 'PGRST202') {
    throw new Error('We couldn’t delete your account: deleting accounts isn’t switched on yet. Please ask through Send feedback.', {
      cause: error,
    })
  }
  if (error) fail('delete your account', error)
}

/** Store one piece of feedback. */
export async function sendFeedback(values, context) {
  const supabase = await getSupabase()
  const { error } = await supabase.from('feedback').insert(toFeedbackRow(values, context))
  if (error) fail('send your feedback', error)
}
