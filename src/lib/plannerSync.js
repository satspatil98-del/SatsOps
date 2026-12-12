/**
 * Keeping one planner the same on every device (cloud sync).
 *
 * Each device keeps its own copy and the account keeps one copy online. When
 * two copies meet they are combined item by item:
 *  - every top-level list (tasks, events, habits, XP …) is a set of items with ids;
 *  - an item changed on both sides keeps the newer change (`updatedAt`);
 *  - a deleted item leaves a note in `deletions` ("tasks:<id>" → when), so the
 *    other copy drops it instead of bringing it back, unless it was edited later;
 *  - "Reset" and "Clear everything" set `resetAt`: the other copy then keeps only
 *    what was added or changed after that moment.
 * The online copy decides the order of items, so every device ends up identical.
 * Pure functions: no storage, no network.
 */

/** How long a deletion is remembered. A device offline for longer could bring an item back. */
export const DELETION_MEMORY_DAYS = 180

const DAY_MS = 86_400_000

/** When an item last changed (ISO text, '' if unknown). XP entries and achievements never change. */
export function stampOf(item) {
  return item?.updatedAt ?? item?.createdAt ?? item?.occurredAt ?? item?.unlockedAt ?? ''
}

const deletionKey = (collection, id) => `${collection}:${id}`

/** The planner's lists of items (tasks, events, habits, XP …), from either copy. */
export function itemCollections(...planners) {
  const names = new Set()
  for (const planner of planners) {
    for (const [key, value] of Object.entries(planner ?? {})) if (Array.isArray(value)) names.add(key)
  }
  return [...names]
}

/** JSON with object keys in a fixed order, so two copies compare equal however they were stored. */
export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map((entry) => stableStringify(entry ?? null)).join(',')}]`
  if (value && typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value ?? null)
}

/** Whether two planners hold exactly the same data. */
export const isSamePlanner = (a, b) => stableStringify(a) === stableStringify(b)

/** Deletions newer than the memory window, relative to `now`. */
export function forgetOldDeletions(deletions, now = new Date()) {
  const cutoff = new Date(now.getTime() - DELETION_MEMORY_DAYS * DAY_MS).toISOString()
  return Object.fromEntries(Object.entries(deletions ?? {}).filter(([, at]) => at >= cutoff))
}

/**
 * A stamp for a change to something last stamped `previous`: now, or 1 ms after
 * `previous` if this device's clock is behind it, so the change always counts as newer.
 */
export function laterStamp(previous, now = new Date()) {
  const after = previous ? new Date(previous).getTime() + 1 : 0
  return new Date(Math.max(now.getTime(), after)).toISOString()
}

/** Now, or `stamp` if this device's clock is behind it. */
const notBefore = (stamp, now) => (stamp > now.toISOString() ? stamp : now.toISOString())

/** Changes on one device keep key order, so plain JSON is enough here. */
const isChanged = (item, old) => JSON.stringify(item) !== JSON.stringify(old)

/**
 * Note what a local change did, comparing the planner `before` and `after` it
 * (mutates `after`): a changed item or profile gets a stamp newer than the
 * version it replaces (unless the change already set one); removed items are
 * noted in `deletions`.
 */
export function recordChanges(before, after, now = new Date()) {
  const deletions = { ...(after.deletions ?? {}) }

  for (const collection of itemCollections(before, after)) {
    const previous = new Map((before[collection] ?? []).map((item) => [item.id, item]))
    const currentIds = new Set()
    for (const item of after[collection] ?? []) {
      currentIds.add(item.id)
      const old = previous.get(item.id)
      const key = deletionKey(collection, item.id)
      if (!old) {
        // Brought back (e.g. an undo): it is newer than its deletion.
        if (deletions[key]) {
          if ('updatedAt' in item) item.updatedAt = laterStamp(deletions[key], now)
          delete deletions[key]
        }
      } else if (!(stampOf(item) > stampOf(old)) && isChanged(item, old)) {
        item.updatedAt = laterStamp(stampOf(old), now)
      }
    }
    for (const [id, old] of previous) {
      // Deleted at or after its last change, even if this device's clock is behind.
      if (!currentIds.has(id)) deletions[deletionKey(collection, id)] = notBefore(stampOf(old), now)
    }
  }

  const profile = after.profile
  if (profile && !(stampOf(profile) > stampOf(before.profile)) && isChanged(profile, before.profile)) {
    profile.updatedAt = laterStamp(stampOf(before.profile), now)
  }

  after.deletions = forgetOldDeletions(deletions, now)
  return after
}

/** Items changed after `resetAt` (all of them when there is no reset to apply). */
const keptAfterReset = (items, resetAt) => (resetAt ? items.filter((item) => stampOf(item) > resetAt) : items)

const isDeleted = (collection, item, deletions) => {
  const deletedAt = deletions[deletionKey(collection, item.id)]
  return Boolean(deletedAt) && deletedAt >= stampOf(item)
}

/** The online copy's items in its order, then items only this device has; newer wins, online copy on a tie. */
function mergeItems(collection, localItems, remoteItems, deletions) {
  const localById = new Map(localItems.map((item) => [item.id, item]))
  const merged = []
  for (const item of remoteItems) {
    const mine = localById.get(item.id)
    localById.delete(item.id)
    const winner = mine && stampOf(mine) > stampOf(item) ? mine : item
    if (!isDeleted(collection, winner, deletions)) merged.push(winner)
  }
  for (const item of localById.values()) {
    if (!isDeleted(collection, item, deletions)) merged.push(item)
  }
  return merged
}

/** Combine every deletion note, keeping the latest time for each item. */
function mergeDeletions(...lists) {
  const merged = {}
  for (const list of lists) {
    for (const [key, at] of Object.entries(list ?? {})) if (!merged[key] || at > merged[key]) merged[key] = at
  }
  return merged
}

/**
 * Combine this device's planner (`local`) with the online copy (`remote`).
 * Both must already be in the current schema. Either may be null.
 */
export function mergePlanners(local, remote, { now = new Date() } = {}) {
  if (!remote) return local
  if (!local) return remote

  const localReset = local.resetAt ?? ''
  const remoteReset = remote.resetAt ?? ''
  const deletions = forgetOldDeletions(mergeDeletions(local.deletions, remote.deletions), now)

  const merged = { ...local, ...remote }
  merged.schemaVersion = Math.max(local.schemaVersion ?? 0, remote.schemaVersion ?? 0)
  merged.resetAt = (localReset > remoteReset ? localReset : remoteReset) || null
  merged.deletions = deletions
  merged.profile = stampOf(local.profile) > stampOf(remote.profile) ? local.profile : remote.profile

  for (const collection of itemCollections(local, remote)) {
    // A reset on one side keeps only what the other side changed after it.
    const localItems = keptAfterReset(local[collection] ?? [], remoteReset > localReset ? remoteReset : null)
    const remoteItems = keptAfterReset(remote[collection] ?? [], localReset > remoteReset ? localReset : null)
    merged[collection] = mergeItems(collection, localItems, remoteItems, deletions)
  }
  return merged
}
