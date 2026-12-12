import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config/supabase.js'
import { describeSignInError, toAccount } from '../lib/account.js'

/**
 * Sign-in with Google through Supabase Auth. The ONLY module that creates the
 * Supabase client; it is downloaded on first use, so local mode never loads it.
 */

const AUTH_STORAGE_KEY = 'satsops:auth'
const AUTH_URL_PARAMS = ['code', 'error', 'error_code', 'error_description', 'sb_flow_id']

let clientPromise = null

/** True when this build has a Supabase project configured. */
export function isAccountsEnabled() {
  return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY)
}

/** The shared Supabase client (also used by accountService). */
export function getSupabase() {
  if (!isAccountsEnabled()) return Promise.reject(new Error('Accounts are not set up for this build.'))
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
        storageKey: AUTH_STORAGE_KEY,
      },
    }),
  )
  return clientPromise
}

/** Remove sign-in leftovers (?code=, ?error=…) from the address bar. */
function clearAuthParams() {
  const url = new URL(window.location.href)
  const hash = new URLSearchParams(url.hash.slice(1))
  const hadParams = AUTH_URL_PARAMS.some((key) => url.searchParams.has(key) || hash.has(key))
  if (!hadParams) return
  for (const key of AUTH_URL_PARAMS) url.searchParams.delete(key)
  if (AUTH_URL_PARAMS.some((key) => hash.has(key))) url.hash = ''
  window.history.replaceState(window.history.state, '', url.toString())
}

/**
 * Finish a sign-in redirect if there is one, otherwise restore the saved session.
 * Resolves with `{ account, error }`; `error` is a sentence for the sign-in screen.
 */
export async function restoreSession() {
  const supabase = await getSupabase()
  const { error } = await supabase.auth.initialize()
  clearAuthParams()
  const { data } = await supabase.auth.getSession()
  const account = toAccount(data.session?.user)
  return { account, error: account ? null : describeSignInError(error) }
}

/** Call `callback(account | null)` whenever the session changes (sign-out, another tab). Returns an unsubscribe function. */
export async function watchAccount(callback) {
  const supabase = await getSupabase()
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(toAccount(session?.user)))
  return () => data.subscription.unsubscribe()
}

/**
 * Send the browser to Google. It comes back to the current page.
 * - `loginHint` (an email): Google goes straight through if that account is signed in there.
 * - `chooseAccount`: always show Google's account list, to switch accounts.
 * With neither, Google decides: no list when only one account is signed in there.
 */
export async function signInWithGoogle({ loginHint, chooseAccount = false } = {}) {
  const supabase = await getSupabase()
  const redirectTo = new URL(window.location.pathname, window.location.origin).href
  const queryParams = chooseAccount ? { prompt: 'select_account' } : loginHint ? { login_hint: loginHint } : null
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: queryParams ? { redirectTo, queryParams } : { redirectTo },
  })
  if (error) throw new Error(describeSignInError(error), { cause: error })
}

/** Sign out on this device only; the planner stays saved here for next time. */
export async function signOut() {
  const supabase = await getSupabase()
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) throw new Error(`We couldn’t sign you out: ${error.message}`, { cause: error })
}
