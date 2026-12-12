import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { LogOut, UserCheck } from 'lucide-react'
import { useToast } from '../components/ui/toast/useToast.js'
import { getFirstName, getReturningStart } from '../lib/account.js'
import {
  fetchAccountProfile,
  recordVisit,
  saveAccountProfile,
  sendFeedback as sendFeedbackRecord,
} from '../services/accountService.js'
import { createAccountData, hasAccountData, hasLocalUserData } from '../services/appDataService.js'
import { isAccountsEnabled, restoreSession, signInWithGoogle, signOut as signOutSession, watchAccount } from '../services/authService.js'
import { readLastAccount, selectStorageAccount, writeLastAccount } from '../services/storage.js'
import { AccountContext } from './accountContext.js'

/** What the "Welcome back" note says, by how this device's planner started. */
const RETURNING_NOTES = {
  device: 'We used your saved details and kept the planner already in this browser.',
  sample: 'We used your saved details. This device starts with the sample week; plans on your other devices stay there.',
  fresh: 'We used your saved details. Plans on your other devices stay there for now.',
}

/**
 * Who is signed in. `status` is:
 *  - 'disabled'   this build has no Supabase project: one local user, no sign-in (tests, local dev)
 *  - 'loading'    finishing a sign-in redirect or restoring the saved session
 *  - 'signed-out' show the sign-in screen
 *  - 'signed-in'  `account` is { id, email, name, avatarUrl }
 * `lastAccount` ({ email, name } or null) is who last signed in on this device.
 */
export function AccountProvider({ children }) {
  const [isEnabled] = useState(isAccountsEnabled)
  const [session, setSession] = useState(() => ({
    status: isEnabled ? 'loading' : 'disabled',
    account: null,
    error: null,
  }))
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [lastAccount, setLastAccount] = useState(() => (isEnabled ? readLastAccount() : null))
  const { notify } = useToast()

  // Actions read the current account through a ref so they can stay stable.
  const accountRef = useRef(null)
  useLayoutEffect(() => {
    accountRef.current = session.account
  }, [session.account])

  // Remember who signed in, so next time the sign-in screen can offer "Continue as …".
  useEffect(() => {
    const account = session.account
    if (!account?.email) return
    writeLastAccount(account)
    setLastAccount({ email: account.email, name: account.name })
  }, [session.account])

  useEffect(() => {
    if (!isEnabled) return undefined
    let isActive = true
    let stopWatching = () => {}

    restoreSession()
      .then(({ account, error }) => {
        if (isActive) setSession({ status: account ? 'signed-in' : 'signed-out', account, error })
      })
      .catch((error) => {
        if (isActive) setSession({ status: 'signed-out', account: null, error: error.message })
      })

    // Sign-outs, expired sessions and sign-ins in another tab.
    watchAccount((account) => {
      if (!isActive) return
      setSession((current) => {
        if (current.status === 'loading' || account?.id === current.account?.id) return current
        return { status: account ? 'signed-in' : 'signed-out', account, error: null }
      })
    })
      .then((stop) => (isActive ? (stopWatching = stop) : stop()))
      .catch(() => {})

    return () => {
      isActive = false
      stopWatching()
    }
  }, [isEnabled])

  /** `{ loginHint }` signs in as a known email; `{ chooseAccount: true }` shows Google's account list. */
  const signIn = useCallback(async ({ loginHint, chooseAccount = false } = {}) => {
    setIsRedirecting(true)
    setSession((current) => ({ ...current, error: null }))
    try {
      await signInWithGoogle({ loginHint, chooseAccount }) // the browser leaves for Google from here
    } catch (error) {
      setIsRedirecting(false)
      setSession((current) => ({ ...current, error: error.message }))
    }
  }, [])

  const signOut = useCallback(async () => {
    try {
      await signOutSession()
      selectStorageAccount(null)
      setSession({ status: 'signed-out', account: null, error: null })
      notify({ title: 'Signed out', description: 'Your planner is still saved on this device.', icon: LogOut })
    } catch (error) {
      notify({ title: 'Something went wrong', description: error.message, tone: 'danger' })
    }
  }, [notify])

  /**
   * Select this account's planner on this device. An account that already has a
   * saved profile (set up on another device or browser) gets its planner here
   * from that profile, without the setup form. Resolves with
   * `{ hasPlanner, hasDevicePlanner, savedProfile }`; the form shows only when
   * `hasPlanner` is false.
   */
  const openWorkspace = useCallback(async () => {
    const account = accountRef.current
    selectStorageAccount(account.id)
    recordVisit(account.id).catch(() => {}) // best effort: only the owner's "last seen" column
    const [hasPlanner, hasDevicePlanner] = await Promise.all([hasAccountData(account.id), hasLocalUserData()])
    if (hasPlanner) return { hasPlanner, hasDevicePlanner, savedProfile: null }

    // Offline or not set up yet: fall back to the form (it starts from the Google name).
    const savedProfile = await fetchAccountProfile(account.id).catch(() => null)
    if (savedProfile) {
      const start = getReturningStart(savedProfile, { hasDevicePlanner })
      try {
        await createAccountData(account.id, { start, details: savedProfile })
        notify({
          title: `Welcome back, ${getFirstName({ ...account, name: savedProfile.name || account.name })}`,
          description: RETURNING_NOTES[start],
          icon: UserCheck,
        })
        return { hasPlanner: true, hasDevicePlanner: false, savedProfile }
      } catch {
        // This browser's old planner couldn't be read: let the person choose in the form, pre-filled.
      }
    }
    return { hasPlanner: false, hasDevicePlanner, savedProfile }
  }, [notify])

  /** Save the first-sign-in form to the account and create the planner on this device. Throws with a readable message. */
  const createPlanner = useCallback(async (details) => {
    const account = accountRef.current
    await saveAccountProfile(account, details)
    await createAccountData(account.id, { start: details.start, details })
  }, [])

  const sendFeedback = useCallback((values, context) => sendFeedbackRecord(values, context), [])

  const value = useMemo(
    () => ({
      ...session,
      lastAccount,
      isRedirecting,
      signIn,
      signOut,
      openWorkspace,
      createPlanner,
      sendFeedback,
    }),
    [session, lastAccount, isRedirecting, signIn, signOut, openWorkspace, createPlanner, sendFeedback],
  )

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}
