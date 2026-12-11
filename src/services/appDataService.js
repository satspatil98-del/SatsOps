import { createSeedData, SCHEMA_VERSION } from '../data/seed.js'
import { readDb, writeDb } from './storage.js'

/** Upgrade steps, keyed by the version they upgrade FROM. Never edit a shipped step. */
const MIGRATIONS = {
  // v1 → v2: one-off dated events (exams, deadlines from photos).
  1: (db) => ({ ...db, events: db.events ?? [], schemaVersion: 2 }),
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
  if (migrated) return migrated === existing ? existing : writeDb(migrated)
  return writeDb(createSeedData())
}

/** Replace everything with fresh sample data, keeping the user's theme choice. */
export async function resetToSampleData() {
  const theme = readDb()?.profile?.theme
  const fresh = createSeedData()
  if (theme) fresh.profile.theme = theme
  return writeDb(fresh)
}
