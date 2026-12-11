import { LOCAL_USER_ID } from '../data/seed.js'
import { updateDb } from './storage.js'

/**
 * Append entries to the XP ledger. Entries are never edited or deleted:
 * reversals are recorded as negative amounts.
 * @param {Array<{ sourceType, sourceId, amount, reason }>} entries
 */
export async function recordXpEvents(entries) {
  return updateDb((db) => {
    const occurredAt = new Date().toISOString()
    const events = entries
      .filter((entry) => entry.amount !== 0)
      .map((entry) => ({ id: crypto.randomUUID(), userId: LOCAL_USER_ID, occurredAt, ...entry }))
    db.xpEvents.push(...events)
    return events
  })
}
