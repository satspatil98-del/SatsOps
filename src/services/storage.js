/**
 * localStorage-backed repository. The ONLY module that touches browser storage
 * (Supabase's own session aside). In Phase 6 this is replaced by Supabase;
 * services keep their async signatures.
 */

/** Key of the single local user's data (no accounts, and data saved before accounts existed). */
export const STORAGE_KEY = 'satsops:v1'

/** Last theme used on this device, read by index.html before the first paint. */
export const THEME_HINT_KEY = 'satsops:theme'

/** The last account signed in on this device, so the sign-in screen can offer "Continue as …". */
export const LAST_ACCOUNT_KEY = 'satsops:last-account'

/** Each signed-in account keeps its planner under its own key on this device. */
export const storageKeyFor = (accountId) => (accountId ? `${STORAGE_KEY}:${accountId}` : STORAGE_KEY)

let activeKey = STORAGE_KEY

/** Point every read and write at this account's data (null = the local user). */
export function selectStorageAccount(accountId) {
  activeKey = storageKeyFor(accountId)
}

function readKey(key) {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function readDb() {
  return readKey(activeKey)
}

export function writeDb(db) {
  window.localStorage.setItem(activeKey, JSON.stringify(db))
  return db
}

export function clearDb() {
  window.localStorage.removeItem(activeKey)
}

/** Whether an account (or the local user, for null) has a planner on this device. */
export function hasStoredDb(accountId) {
  return readKey(storageKeyFor(accountId)) !== null
}

/** The planner saved on this device before accounts existed, or null. */
export function readLocalUserDb() {
  return readKey(STORAGE_KEY)
}

/** Remove the pre-accounts planner once an account has taken it over. */
export function clearLocalUserDb() {
  window.localStorage.removeItem(STORAGE_KEY)
}

/** Which account's data is selected (null = the local user). */
export const getStorageAccount = () => (activeKey === STORAGE_KEY ? null : activeKey.slice(STORAGE_KEY.length + 1))

/** Save a planner for an account without selecting it. */
export function writeAccountDb(accountId, db) {
  window.localStorage.setItem(storageKeyFor(accountId), JSON.stringify(db))
  return db
}

/** The theme last used on this device, or null. */
export function readThemeHint() {
  try {
    return window.localStorage.getItem(THEME_HINT_KEY)
  } catch {
    return null
  }
}

/** Remember the theme for the next page load (sign-in screen included). */
export function writeThemeHint(theme) {
  try {
    window.localStorage.setItem(THEME_HINT_KEY, theme)
  } catch {
    // Private browsing can refuse storage; the theme still applies for this visit.
  }
}

/** The last account signed in on this device (`{ email, name }`), or null. */
export function readLastAccount() {
  const saved = readKey(LAST_ACCOUNT_KEY)
  if (typeof saved?.email !== 'string' || !saved.email) return null
  return { email: saved.email, name: typeof saved.name === 'string' ? saved.name : '' }
}

/** Remember who signed in, for the next visit's sign-in screen. Only the email and name are kept. */
export function writeLastAccount({ email, name }) {
  try {
    window.localStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify({ email, name: name ?? '' }))
  } catch {
    // Private browsing can refuse storage; the sign-in screen then shows the plain Google button.
  }
}

/** Read, apply `mutate(db)` (which returns the value to resolve with), then persist. */
export function updateDb(mutate) {
  const db = readDb()
  if (!db) throw new Error('SatsOps data has not been initialised.')
  const result = mutate(db)
  writeDb(db)
  return result
}

const clone = (value) => structuredClone(value)

/** Append an item to a collection. Resolves with a copy. */
export function insertItem(collection, item) {
  return updateDb((db) => {
    db[collection] = [...(db[collection] ?? []), item]
    return clone(item)
  })
}

/** Shallow-merge `patch` into the item with `id`. Resolves with the updated copy. */
export function patchItem(collection, id, patch) {
  return updateDb((db) => {
    const item = (db[collection] ?? []).find((entry) => entry.id === id)
    if (!item) throw new Error(`Item ${id} not found in ${collection}.`)
    Object.assign(item, patch, { updatedAt: new Date().toISOString() })
    return clone(item)
  })
}

/** Remove matching items. Resolves with the removed ids. */
export function removeWhere(collection, predicate) {
  return updateDb((db) => {
    const items = db[collection] ?? []
    const removed = items.filter(predicate).map((item) => item.id)
    db[collection] = items.filter((item) => !predicate(item))
    return removed
  })
}
