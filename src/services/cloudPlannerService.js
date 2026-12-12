import { getSupabase } from './authService.js'

/**
 * The account's online copy of its planner: one row per account in the
 * `planners` table. Row-Level Security lets each signed-in person read and
 * change only their own row (supabase/schema.sql).
 *
 * `revision` goes up by one on every save. A save names the revision it
 * started from and is refused when another device saved in between, so no
 * device ever overwrites changes it has not seen (`PlannerConflictError`).
 */

/** How long one request may take before we treat the device as offline. */
const REQUEST_TIMEOUT_MS = 10_000

/** Another device saved first: fetch again, combine and retry. */
export class PlannerConflictError extends Error {
  constructor() {
    super('Your planner was changed on another device at the same moment.')
    this.name = 'PlannerConflictError'
  }
}

/** The planners table hasn't been created in Supabase yet (setup step not run). */
export class SyncNotSetUpError extends Error {
  constructor(cause) {
    super('Online sync isn’t set up for this app yet.', { cause })
    this.name = 'SyncNotSetUpError'
  }
}

const MISSING_TABLE_CODES = new Set(['42P01', 'PGRST205', 'PGRST106'])
const UNIQUE_VIOLATION = '23505'

const fail = (action, error) => {
  if (MISSING_TABLE_CODES.has(error.code)) throw new SyncNotSetUpError(error)
  throw new Error(`We couldn’t ${action}: ${error.message}`, { cause: error })
}

const timeout = () => AbortSignal.timeout(REQUEST_TIMEOUT_MS)

/** The online copy, as `{ data, revision }`, or null if this account hasn't saved one yet. */
export async function fetchCloudPlanner(accountId) {
  const supabase = await getSupabase()
  const { data, error } = await supabase
    .from('planners')
    .select('data, revision')
    .eq('user_id', accountId)
    .abortSignal(timeout())
    .maybeSingle()
  if (error) fail('load your planner from your account', error)
  return data ? { data: data.data, revision: Number(data.revision) } : null
}

/** Just the online copy's revision (null if there is none): a cheap check for changes. */
export async function fetchCloudRevision(accountId) {
  const supabase = await getSupabase()
  const { data, error } = await supabase
    .from('planners')
    .select('revision')
    .eq('user_id', accountId)
    .abortSignal(timeout())
    .maybeSingle()
  if (error) fail('check your planner in your account', error)
  return data ? Number(data.revision) : null
}

/** Save the first online copy. Resolves with its revision. */
export async function createCloudPlanner(accountId, planner) {
  const supabase = await getSupabase()
  const { error } = await supabase
    .from('planners')
    .insert({ user_id: accountId, data: planner, schema_version: planner.schemaVersion, revision: 1 })
    .abortSignal(timeout())
  if (error?.code === UNIQUE_VIOLATION) throw new PlannerConflictError()
  if (error) fail('save your planner to your account', error)
  return 1
}

/** Replace the online copy, if it is still at `revision`. Resolves with the new revision. */
export async function updateCloudPlanner(accountId, planner, revision) {
  const supabase = await getSupabase()
  const { data, error } = await supabase
    .from('planners')
    .update({
      data: planner,
      schema_version: planner.schemaVersion,
      revision: revision + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', accountId)
    .eq('revision', revision)
    .select('revision')
    .abortSignal(timeout())
  if (error) fail('save your planner to your account', error)
  if (!data?.length) throw new PlannerConflictError()
  return Number(data[0].revision)
}
