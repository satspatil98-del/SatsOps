/**
 * Accounts: who is signed in, what we ask on first sign-in, and how a profile
 * is stored in the shared `profiles` table. Pure functions only.
 */

export const OCCUPATION_OPTIONS = [
  { value: 'student', label: 'Student', placeholder: 'e.g. MBA, Year 2' },
  { value: 'professional', label: 'Working professional', placeholder: 'e.g. Product analyst' },
  { value: 'freelancer', label: 'Freelancer', placeholder: 'e.g. Brand designer' },
  { value: 'other', label: 'Other', placeholder: 'e.g. Preparing for CAT' },
]

export const OCCUPATION_LABELS = Object.fromEntries(OCCUPATION_OPTIONS.map((option) => [option.value, option.label]))

/** How a new planner starts: empty, with the sample week, or with the data already on this device. */
export const START_OPTIONS = ['fresh', 'sample', 'device']

export const NAME_MAX_LENGTH = 60
export const LABEL_MAX_LENGTH = 60

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

/** The signed-in person, from a Supabase auth user (or null when signed out). */
export function toAccount(user) {
  if (!user?.id) return null
  const meta = user.user_metadata ?? {}
  return {
    id: user.id,
    email: user.email ?? meta.email ?? '',
    name: (meta.full_name ?? meta.name ?? '').trim(),
    avatarUrl: meta.avatar_url ?? meta.picture ?? null,
  }
}

/** "Priya" from "Priya Sharma"; falls back to the part of the email before the @. */
export function getFirstName(account) {
  const name = account?.name?.trim()
  if (name) return name.split(/\s+/)[0]
  return account?.email?.split('@')[0] ?? ''
}

/** Starting values for the first-sign-in form: a saved profile wins, then the Google name. */
export function getOnboardingDefaults(account, savedProfile) {
  return {
    name: savedProfile?.name ?? account?.name ?? '',
    occupationType: savedProfile?.occupationType ?? 'student',
    occupationLabel: savedProfile?.occupationLabel ?? '',
    dayStart: savedProfile?.dayStart ?? '07:00',
    dayEnd: savedProfile?.dayEnd ?? '23:00',
  }
}

/** Validate the first-sign-in form. Returns `{ values, errors, isValid }`. */
export function validateOnboardingInput(input, { canKeepDeviceData = false } = {}) {
  const values = {
    name: (input.name ?? '').trim().replace(/\s+/g, ' '),
    occupationType: OCCUPATION_LABELS[input.occupationType] ? input.occupationType : 'other',
    occupationLabel: (input.occupationLabel ?? '').trim().replace(/\s+/g, ' '),
    dayStart: input.dayStart ?? '',
    dayEnd: input.dayEnd ?? '',
    start: input.start,
  }
  const errors = {}

  if (!values.name) errors.name = 'Enter your name.'
  else if (values.name.length > NAME_MAX_LENGTH) errors.name = `Keep it under ${NAME_MAX_LENGTH} characters.`

  if (values.occupationLabel.length > LABEL_MAX_LENGTH) {
    errors.occupationLabel = `Keep it under ${LABEL_MAX_LENGTH} characters.`
  }

  if (!TIME_PATTERN.test(values.dayStart)) errors.dayStart = 'Enter a time.'
  if (!TIME_PATTERN.test(values.dayEnd)) errors.dayEnd = 'Enter a time.'
  else if (!errors.dayStart && values.dayEnd <= values.dayStart) errors.dayEnd = 'Your day should end after it starts.'

  const allowedStarts = canKeepDeviceData ? START_OPTIONS : START_OPTIONS.filter((option) => option !== 'device')
  if (!allowedStarts.includes(values.start)) errors.start = 'Choose how to start.'

  return { values, errors, isValid: Object.keys(errors).length === 0 }
}

/** A row for the `profiles` table (snake_case columns). */
export function toProfileRow(account, details, { timezone, now = new Date() } = {}) {
  const at = now.toISOString()
  return {
    id: account.id,
    email: account.email || null,
    name: details.name,
    avatar_url: account.avatarUrl,
    occupation_type: details.occupationType,
    occupation_label: details.occupationLabel || null,
    day_start: details.dayStart,
    day_end: details.dayEnd,
    timezone: timezone ?? null,
    start_mode: details.start ?? null,
    updated_at: at,
    last_seen_at: at,
  }
}

/** Profile details from a `profiles` row, or null. */
export function fromProfileRow(row) {
  if (!row) return null
  return {
    name: row.name ?? '',
    occupationType: row.occupation_type ?? 'student',
    occupationLabel: row.occupation_label ?? '',
    dayStart: row.day_start ?? '07:00',
    dayEnd: row.day_end ?? '23:00',
    startMode: START_OPTIONS.includes(row.start_mode) ? row.start_mode : null,
  }
}

/**
 * How a returning account's planner starts on a device that has none yet, so
 * the setup form isn't shown again: keep the planner already in this browser,
 * otherwise the sample week if that is how they first started, otherwise empty.
 */
export function getReturningStart(savedProfile, { hasDevicePlanner = false } = {}) {
  if (hasDevicePlanner) return 'device'
  return savedProfile?.startMode === 'sample' ? 'sample' : 'fresh'
}

/** A friendly sentence for a failed sign-in (cancelled, misconfigured or offline). */
export function describeSignInError(error) {
  if (!error) return null
  const text = `${error.code ?? ''} ${error.error ?? ''} ${error.message ?? ''}`.toLowerCase()
  if (text.includes('access_denied') || text.includes('cancel')) return 'Sign-in was cancelled. Try again when you’re ready.'
  if (text.includes('failed to fetch') || text.includes('network')) {
    return 'We couldn’t reach the sign-in service. Check your connection and try again.'
  }
  if (text.includes('redirect') || text.includes('provider is not enabled') || text.includes('unsupported provider')) {
    return 'Google sign-in isn’t set up correctly yet. Please let the person who shared this link know.'
  }
  return error.message ? `We couldn’t sign you in: ${error.message}` : 'We couldn’t sign you in. Please try again.'
}
