import { updateDb, writeThemeHint } from './storage.js'

const EDITABLE_FIELDS = ['name', 'theme', 'dayStart', 'dayEnd', 'currency', 'reminders']

/** Update allowed profile fields. Resolves with the updated profile. */
export async function updateProfile(patch) {
  return updateDb((db) => {
    for (const field of EDITABLE_FIELDS) {
      if (field in patch) db.profile[field] = patch[field]
    }
    db.profile.updatedAt = new Date().toISOString()
    if ('theme' in patch) writeThemeHint(db.profile.theme)
    return { ...db.profile }
  })
}
