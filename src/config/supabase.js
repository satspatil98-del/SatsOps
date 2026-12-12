/**
 * Supabase project settings for accounts and feedback. Both values are public
 * by design: they ship in the page, and Row-Level Security protects the data.
 * The deploy workflow sets them; for local development put them in `.env.local`.
 * Without them SatsOps runs as before: one local user and no sign-in (tests use this).
 */
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? ''
export const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''

/** Short commit id of this build, sent with feedback ("dev" locally). */
export const APP_VERSION = (import.meta.env.VITE_APP_VERSION ?? 'dev').slice(0, 7)
