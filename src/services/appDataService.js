import { createEmptyData, createSeedData, SCHEMA_VERSION } from '../data/seed.js'
import {
  clearLocalUserDb,
  getStorageAccount,
  hasStoredDb,
  readDb,
  readLocalUserDb,
  readThemeHint,
  writeAccountDb,
  writeDb,
  writeThemeHint,
} from './storage.js'

/** Profile fields a person chose (first sign-in form); kept when they reset or start over. */
const PROFILE_DETAIL_FIELDS = ['name', 'occupationType', 'occupationLabel', 'dayStart', 'dayEnd']

const pickFields = (source, fields) =>
  Object.fromEntries(fields.filter((field) => source?.[field] !== undefined).map((field) => [field, source[field]]))

/** Upgrade steps, keyed by the version they upgrade FROM. Never edit a shipped step. */
const MIGRATIONS = {
  // v1 → v2: one-off dated events (exams, deadlines from photos).
  1: (db) => ({ ...db, events: db.events ?? [], schemaVersion: 2 }),
  // v2 → v3: every task, event and class records where it came from (typed, photo or file).
  2: (db) => ({
    ...db,
    tasks: (db.tasks ?? []).map((task) => ({
      ...task,
      source: task.source ?? (task.notes?.includes('Added from a photo') ? 'photo' : 'manual'),
      sourceFile: task.sourceFile ?? null,
    })),
    events: (db.events ?? []).map((event) => ({ ...event, source: event.source ?? 'manual', sourceFile: event.sourceFile ?? null })),
    fixedEvents: (db.fixedEvents ?? []).map((event) => ({ ...event, source: event.source ?? 'manual', sourceFile: event.sourceFile ?? null })),
    schemaVersion: 3,
  }),
}

/** Bring stored data up to the current schema, or null if it can't be upgraded. */
export function migrate(db) {
  let current = db
  while (current.schemaVersion < SCHEMA_VERSION) {
    const step = MIGRATIONS[current.schemaVersion]
    if (!step) return null
    current = step(current)
  }
  return current.schemaVersion === SCHEMA_VERSION ? current : null
}

/** Load all of the current user's data, migrating old data and seeding sample data on first run. */
export async function loadAppData() {
  const existing = readDb()
  // Never overwrite data saved by a newer build (e.g. an old tab left open).
  if (existing?.schemaVersion > SCHEMA_VERSION) {
    throw new Error('This data was saved by a newer version of SatsOps. Reload the page to get the latest version.')
  }
  const migrated = existing ? migrate(existing) : null
  const data = migrated ? (migrated === existing ? existing : writeDb(migrated)) : writeDb(createSeedData())
  if (data.profile?.theme) writeThemeHint(data.profile.theme)
  return data
}

/** Replace `fresh`'s profile choices with the current ones: the theme, plus the account's own details when signed in. */
function keepProfileChoices(fresh) {
  const current = readDb()?.profile
  const fields = getStorageAccount() ? [...PROFILE_DETAIL_FIELDS, 'theme'] : ['theme']
  fresh.profile = { ...fresh.profile, ...pickFields(current, fields) }
  return writeDb(fresh)
}

/** Replace everything with fresh sample data, keeping the user's theme choice (and, signed in, their profile). */
export async function resetToSampleData() {
  return keepProfileChoices(createSeedData())
}

/** Clear every task, class, event, habit, goal and XP entry, keeping the profile. */
export async function clearAllData() {
  return keepProfileChoices(createEmptyData())
}

// ---------------------------------------------------------------- accounts

/** Whether this account already has a planner on this device. */
export async function hasAccountData(accountId) {
  return hasStoredDb(accountId)
}

/** Whether this device has a planner from before sign-in existed, which an account can keep. */
export async function hasLocalUserData() {
  return readLocalUserDb() !== null
}

/**
 * Create a new account's planner on this device.
 * `start`: 'fresh' (empty), 'sample' (the sample week) or 'device' (keep the planner already here).
 * `details`: the first-sign-in form (name, occupation, day hours).
 */
export async function createAccountData(accountId, { start, details }) {
  let data
  if (start === 'device') {
    const existing = readLocalUserDb()
    data = existing && existing.schemaVersion <= SCHEMA_VERSION ? migrate(existing) : null
    if (!data) throw new Error('The planner on this device couldn’t be read. Choose another way to start.')
  } else {
    data = start === 'sample' ? createSeedData() : createEmptyData()
    data.profile.theme = readThemeHint() ?? data.profile.theme
  }

  data.profile = { ...data.profile, ...pickFields(details, PROFILE_DETAIL_FIELDS), updatedAt: new Date().toISOString() }
  writeAccountDb(accountId, data)
  if (start === 'device') clearLocalUserDb()
  return data
}
