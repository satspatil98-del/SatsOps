import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { LogOut, UserCheck, UserX } from 'lucide-react'
import { useToast } from '../components/ui/toast/useToast.js'
import { getFirstName } from '../lib/account.js'
import {
  deleteAccount as deleteAccountRecord,
  fetchAccountProfile,
  recordVisit,
  saveAccountProfile,
  sendFeedback as sendFeedbackRecord,
} from '../services/accountService.js'
import { createAccountData, hasAccountData } from '../services/appDataService.js'
import { isAccountsEnabled, restoreSession, signInWithGoogle, signOut as signOutSession, watchAccount } from '../services/authService.js'
import { unsubscribeDevice } from '../services/pushService.js'
import { forgetThisDevice, markRemindersOff, startReminders, stopReminders } from '../services/reminderService.js'
import { forgetAccount, readAccountDb, readLastAccount, selectStorageAccount, writeLastAccount } from '../services/storage.js'
import {
  flushSync,
  getSyncStatus,
  startSync,
  stopSync,
  syncNow as syncWithAccount,
  watchSyncStatus,
} from '../services/syncService.js'
import { AccountContext } from './accountContext.js'

/** What the "Welcome back" note says, by how this device's planner started (and whether sync works). */
const RETURNING_NOTE = 'We used your saved details. Plans on your other devices stay there for now.'
const RETURNING_NOTE_WITH_SYNC = 'We used your saved details. Plans from your other devices appear once they open SatsOps again.'

/** How long opening waits for the first sync before showing this device's copy (it updates when the sync lands). */
const FIRST_SYNC_WAIT_MS = 2_000
/** How long signing out waits to send the last changes. */
const SIGN_OUT_FLUSH_MS = 4_000

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Signing out stops reminders on this device, so a shared phone or laptop
 * doesn't keep showing someone else's. If the account can't be told (offline),
 * the browser still drops the subscription and the next send forgets it.
 */
async function forgetDeviceOnSignOut(accountId) {
  try {
    const remaining = await forgetThisDevice()
    if (remaining === 0) await markRemindersOff(accountId)
  } catch {
    await unsubscribeDevice().catch(() => {})
  }
}

/**
 * Who is signed in, and whether their planner is in sync. `status` is:
 *  - 'disabled'   this build has no Supabase project: one local user, no sign-in (tests, local dev)
 *  - 'loading'    finishing a sign-in redirect or restoring the saved session
 *  - 'signed-out' show the sign-in screen
 *  - 'signed-in'  `account` is { id, email, name, avatarUrl }
 * `lastAccount` ({ email, name } or null) is who last signed in on this device.
 * `syncStatus` is `{ state, lastSyncedAt, message }` from `syncService` ('off' unless signed in).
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
  const syncStatus = useSyncExternalStore(watchSyncStatus, getSyncStatus)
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

  // Signed out here or in another tab: stop syncing (the planner stays on this device).
  useEffect(() => {
    if (session.status !== 'signed-in') {
      stopSync()
      stopReminders()
    }
  }, [session.status])
  useEffect(
    () => () => {
      stopSync()
      stopReminders()
    },
    [],
  )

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
      await Promise.race([forgetDeviceOnSignOut(accountRef.current.id), wait(SIGN_OUT_FLUSH_MS)])
      await Promise.race([flushSync(), wait(SIGN_OUT_FLUSH_MS)]) // send the last changes while still signed in
      await signOutSession()
      stopSync()
      stopReminders()
      selectStorageAccount(null)
      setSession({ status: 'signed-out', account: null, error: null })
      notify({ title: 'Signed out', description: 'Your planner is still saved on this device.', icon: LogOut })
    } catch (error) {
      notify({ title: 'Something went wrong', description: error.message, tone: 'danger' })
    }
  }, [notify])

  /**
   * Delete the account for good (Settings): its login, profile, planner and
   * feedback in Supabase, then its planner on this device. Syncing stops first
   * so nothing is sent back; if the deletion fails it starts again. Resolves
   * true when deleted; on failure it says why in a toast and resolves false.
   */
  const deleteAccount = useCallback(async () => {
    const account = accountRef.current
    stopSync()
    stopReminders()
    try {
      await deleteAccountRecord()
    } catch (error) {
      startSync(account.id)
      startReminders(account.id)
      notify({ title: 'Your account wasn’t deleted', description: error.message, tone: 'danger' })
      return false
    }
    await unsubscribeDevice().catch(() => {}) // its devices and reminders went with the account
    await signOutSession().catch(() => {}) // the login no longer exists; this only clears this device
    selectStorageAccount(null)
    forgetAccount(account.id, account.email)
    setLastAccount(readLastAccount())
    setSession({ status: 'signed-out', account: null, error: null })
    notify({
      title: 'Account deleted',
      description: 'Your account, planner and feedback have been removed from SatsOps.',
      icon: UserX,
    })
    return true
  }, [notify])

  /**
   * Select this account's planner on this device and start syncing it with the
   * account's online copy. On a device with no planner yet, the online copy is
   * brought here; failing that, an account with a saved profile (set up
   * elsewhere before sync existed) gets a planner from that profile. Either
   * way there is no setup form. A planner made here always starts empty
   * (level 1, no XP). Resolves with `{ hasPlanner, savedProfile }`; the form
   * shows only when `hasPlanner` is false.
   */
  const openWorkspace = useCallback(async () => {
    const account = accountRef.current
    selectStorageAccount(account.id)
    recordVisit(account.id).catch(() => {}) // best effort: only the owner's "last seen" column
    const hadPlanner = await hasAccountData(account.id)
    const firstSync = startSync(account.id)
    startReminders(account.id)
    if (hadPlanner) {
      // Open with the latest copy if it comes quickly; otherwise the page updates when it lands.
      await Promise.race([firstSync, wait(FIRST_SYNC_WAIT_MS)])
      return { hasPlanner: true, savedProfile: null }
    }

    const { state: syncState } = await firstSync
    if (await hasAccountData(account.id)) {
      const name = readAccountDb(account.id)?.profile?.name || account.name
      notify({
        title: `Welcome back, ${getFirstName({ ...account, name })}`,
        description: 'Your planner is here from your account, the same as on your other devices.',
        icon: UserCheck,
      })
      return { hasPlanner: true, savedProfile: null }
    }

    // Offline or not set up yet: fall back to the form (it starts from the Google name).
    const savedProfile = await fetchAccountProfile(account.id).catch(() => null)
    if (savedProfile) {
      try {
        await createAccountData(account.id, { details: savedProfile })
        notify({
          title: `Welcome back, ${getFirstName({ ...account, name: savedProfile.name || account.name })}`,
          description: syncState === 'synced' ? RETURNING_NOTE_WITH_SYNC : RETURNING_NOTE,
          icon: UserCheck,
        })
        return { hasPlanner: true, savedProfile }
      } catch {
        // The planner couldn't be saved here: show the form, pre-filled, so the person can try again.
      }
    }
    return { hasPlanner: false, savedProfile }
  }, [notify])

  /** Save the first-sign-in form to the account and create the planner on this device. Throws with a readable message. */
  const createPlanner = useCallback(async (details) => {
    const account = accountRef.current
    await saveAccountProfile(account, details)
    await createAccountData(account.id, { details })
  }, [])

  const sendFeedback = useCallback((values, context) => sendFeedbackRecord(values, context), [])

  /** Sync with the account now (Settings). Resolves with the sync status. */
  const syncNow = useCallback(() => syncWithAccount(), [])

  const value = useMemo(
    () => ({
      ...session,
      lastAccount,
      isRedirecting,
      syncStatus,
      signIn,
      signOut,
      deleteAccount,
      openWorkspace,
      createPlanner,
      sendFeedback,
      syncNow,
    }),
    [session, lastAccount, isRedirecting, syncStatus, signIn, signOut, deleteAccount, openWorkspace, createPlanner, sendFeedback, syncNow],
  )

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}
