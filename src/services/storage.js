/**
 * localStorage-backed repository. The ONLY module that touches browser storage.
 * In Phase 6 this is replaced by Supabase; services keep their async signatures.
 */
export const STORAGE_KEY = 'satsops:v1'

export function readDb() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function writeDb(db) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
  return db
}

export function clearDb() {
  window.localStorage.removeItem(STORAGE_KEY)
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
