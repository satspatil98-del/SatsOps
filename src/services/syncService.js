import { SCHEMA_VERSION } from '../data/seed.js'
import { isSamePlanner, mergePlanners } from '../lib/plannerSync.js'
import { migrate } from './appDataService.js'
import {
  createCloudPlanner,
  fetchCloudPlanner,
  fetchCloudRevision,
  PlannerConflictError,
  SyncNotSetUpError,
  updateCloudPlanner,
} from './cloudPlannerService.js'
import { readAccountDb, watchDbWrites, writeAccountDb } from './storage.js'

/**
 * Keeps the signed-in account's planner on this device and its online copy the
 * same. One sync = fetch the online copy, combine it with this device's
 * (lib/plannerSync.js), save the result here if it changed, and upload it if
 * the online copy is missing anything.
 *
 * A sync runs when the workspace opens, about 1.5 seconds after each change,
 * when the page comes back into view or regains focus, when the device comes
 * back online, and every minute while the page is visible. Syncs never overlap.
 * When nothing changed here since the last sync, it first asks only for the
 * online copy's revision and downloads the planner only if that moved on.
 * Signed out (or without accounts) nothing here runs.
 */

const SYNC_DELAY_MS = 1_500
const PULL_INTERVAL_MS = 60_000
const MIN_PULL_GAP_MS = 5_000
const MAX_ATTEMPTS = 3

/**
 * `state`: 'off' (not signed in), 'syncing', 'synced', 'offline', 'not-set-up'
 * (the planners table is missing), 'outdated' (a newer version of the app saved
 * the online copy) or 'error' (`message` says why).
 */
const OFF = { state: 'off', lastSyncedAt: null, message: null }

let status = OFF
const statusListeners = new Set()
let session = null

class OutdatedAppError extends Error {
  constructor() {
    super('Your planner was saved by a newer version of SatsOps. Reload the page to keep syncing.')
    this.name = 'OutdatedAppError'
  }
}

function setStatus(next) {
  status = { ...status, ...next }
  for (const listener of statusListeners) listener()
}

/** The current sync status (a new object whenever it changes). */
export const getSyncStatus = () => status

/** Call `listener()` whenever the status changes. Returns an unsubscribe function. */
export function watchSyncStatus(listener) {
  statusListeners.add(listener)
  return () => statusListeners.delete(listener)
}

const isPlannerShape = (data) =>
  Boolean(data) && typeof data === 'object' && typeof data.schemaVersion === 'number' && typeof data.profile === 'object'

/** A planner in the current schema, or throws (newer app, or unreadable). Null stays null. */
function toCurrent(data, where) {
  if (data === null || data === undefined) return null
  if (!isPlannerShape(data)) throw new Error(`The planner ${where} couldn’t be read.`)
  if (data.schemaVersion > SCHEMA_VERSION) throw new OutdatedAppError()
  const current = migrate(data)
  if (!current) throw new Error(`The planner ${where} couldn’t be read.`)
  return current
}

/** Whether the online copy is still the one this device last synced with (and nothing changed here). */
async function isUpToDate(run) {
  if (run.hasLocalChanges || run.knownRevision === null) return false
  const revision = await fetchCloudRevision(run.accountId)
  run.lastPullAt = Date.now()
  return revision === run.knownRevision && !run.hasLocalChanges
}

/** One sync for `run`'s account. Retries when another device saved at the same moment. */
async function syncOnce(run) {
  if (await isUpToDate(run)) return
  for (let attempt = 1; ; attempt += 1) {
    const cloud = await fetchCloudPlanner(run.accountId)
    if (run.isStopped) return
    run.lastPullAt = Date.now()

    // Read this device's copy only now: changes made while we waited are included,
    // and any made from here on mark the device as changed again.
    run.hasLocalChanges = false
    const stored = readAccountDb(run.accountId)
    const local = toCurrent(stored, 'on this device')
    const remote = toCurrent(cloud?.data ?? null, 'in your account')
    const merged = mergePlanners(local, remote)
    run.knownRevision = cloud?.revision ?? null
    if (!merged) return // nothing to sync yet (setup form still open)

    if (!stored || !isSamePlanner(merged, stored)) writeAccountDb(run.accountId, merged, 'sync')
    if (cloud && isSamePlanner(merged, cloud.data)) return

    try {
      run.knownRevision = await (cloud
        ? updateCloudPlanner(run.accountId, merged, cloud.revision)
        : createCloudPlanner(run.accountId, merged))
      return
    } catch (error) {
      if (!(error instanceof PlannerConflictError) || attempt >= MAX_ATTEMPTS) throw error
    }
  }
}

const OFFLINE_PATTERN = /failed to fetch|networkerror|network request failed|load failed|aborterror|timeouterror|timed out/i

function describeFailure(error) {
  if (error instanceof SyncNotSetUpError) return { state: 'not-set-up', message: error.message }
  if (error instanceof OutdatedAppError) return { state: 'outdated', message: error.message }
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false
  if (isOffline || OFFLINE_PATTERN.test(`${error?.name ?? ''} ${error?.message ?? ''}`)) {
    return { state: 'offline', message: 'You’re offline. Changes are saved on this device and sync when you’re back online.' }
  }
  return { state: 'error', message: error?.message || 'Sync failed.' }
}

/** Run queued syncs one after another until none is left. */
async function drain(run) {
  try {
    while (run.isQueued && !run.isStopped && !run.isHalted) {
      run.isQueued = false
      setStatus({ state: 'syncing' })
      try {
        await syncOnce(run)
        if (!run.isStopped) setStatus({ state: 'synced', lastSyncedAt: new Date().toISOString(), message: null })
      } catch (error) {
        if (run.isStopped) return
        run.hasLocalChanges = true // unsure what reached the account: compare in full next time
        const failure = describeFailure(error)
        setStatus(failure)
        // A newer app saved the online copy: only a reload helps. (A missing table is retried on the
        // next change, focus or minute, so creating it starts sync without a reload.)
        if (failure.state === 'outdated') run.isHalted = true
        return
      }
    }
  } finally {
    run.current = null
  }
}

/** Queue a sync; resolves when the queue is empty, with the status. Never rejects. */
function requestSync(run) {
  if (run.isStopped || run.isHalted) return Promise.resolve(status)
  clearTimeout(run.timer)
  run.timer = null
  run.isQueued = true
  run.current ??= drain(run)
  return run.current.then(() => status)
}

function scheduleSync(run) {
  if (run.isStopped || run.isHalted) return
  clearTimeout(run.timer)
  run.timer = setTimeout(() => requestSync(run), SYNC_DELAY_MS)
}

function pullIfStale(run) {
  if (Date.now() - run.lastPullAt >= MIN_PULL_GAP_MS) requestSync(run)
}

/** Listen for changes on this page, focus, visibility and the network. Returns a cleanup function. */
function watchTriggers(run) {
  const stopWatchingWrites = watchDbWrites(({ accountId, origin }) => {
    if (origin !== 'app' || accountId !== run.accountId) return
    run.hasLocalChanges = true
    scheduleSync(run)
  })
  const handleVisibility = () => {
    if (document.visibilityState === 'hidden') {
      if (run.timer) requestSync(run) // send pending changes before the page may be closed
    } else {
      pullIfStale(run)
    }
  }
  const handleFocus = () => pullIfStale(run)
  const handleOnline = () => requestSync(run)
  const handlePageHide = () => run.timer && requestSync(run)
  const interval = setInterval(() => document.visibilityState === 'visible' && pullIfStale(run), PULL_INTERVAL_MS)

  document.addEventListener('visibilitychange', handleVisibility)
  window.addEventListener('focus', handleFocus)
  window.addEventListener('online', handleOnline)
  window.addEventListener('pagehide', handlePageHide)
  return () => {
    stopWatchingWrites()
    clearInterval(interval)
    document.removeEventListener('visibilitychange', handleVisibility)
    window.removeEventListener('focus', handleFocus)
    window.removeEventListener('online', handleOnline)
    window.removeEventListener('pagehide', handlePageHide)
  }
}

/**
 * Start keeping this account's planner in sync (stopping any other account's).
 * Resolves after the first sync, with the status; it never rejects. When the
 * device has no planner yet, the first sync brings the online copy here.
 */
export function startSync(accountId) {
  if (session?.accountId === accountId) return requestSync(session)
  stopSync()
  const run = {
    accountId,
    timer: null,
    current: null,
    isQueued: false,
    isStopped: false,
    isHalted: false,
    lastPullAt: 0,
    hasLocalChanges: true, // the first sync always compares in full
    knownRevision: null, // the online revision this device's copy already includes
  }
  run.cleanup = watchTriggers(run)
  session = run
  return requestSync(run)
}

/** Stop syncing (sign-out, another account). Unsent changes stay on this device and go up next time. */
export function stopSync() {
  if (!session) return
  session.isStopped = true
  clearTimeout(session.timer)
  session.cleanup()
  session = null
  setStatus(OFF)
}

/** Sync now, comparing in full (the "Sync now" button). Resolves with the status. */
export function syncNow() {
  if (!session) return Promise.resolve(status)
  session.isHalted = false
  session.hasLocalChanges = true
  return requestSync(session)
}

/** Send changes still waiting for their sync, e.g. before signing out. Resolves with the status. */
export function flushSync() {
  if (!session) return Promise.resolve(status)
  if (session.timer) return requestSync(session)
  return session.current ? session.current.then(() => status) : Promise.resolve(status)
}
