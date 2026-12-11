import { LOCAL_USER_ID } from '../data/seed.js'

/** Wrap fields with the columns every stored entity has (matches future Supabase rows). */
export function newEntity(fields) {
  const now = new Date().toISOString()
  return { id: crypto.randomUUID(), userId: LOCAL_USER_ID, createdAt: now, updatedAt: now, ...fields }
}
