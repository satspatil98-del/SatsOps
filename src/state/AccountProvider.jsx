import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { LogOut } from 'lucide-react'
import { useToast } from '../components/ui/toast/useToast.js'
import {
  fetchAccountProfile,
  recordVisit,
  saveAccountProfile,
  sendFeedback as sendFeedbackRecord,
} from '../services/accountService.js'
import { createAccountData, hasAccountData, hasLocalUserData } from '../services/appDataService.js'
import { isAccountsEnabled, restoreSession, signInWithGoogle, signOut as signOutSession, watchAccount } from '../services/authService.js'
import { selectStorageAccount } from '../services/storage.js'
import { AccountContext } from './accountContext.js'

/**
 * Who is signed in. `status` is:
 *  - 'disabled'   this build has no Supabase project: one local user, no sign-in (tests, local dev)
 *  - 'loading'    finishing a sign-in redirect or restoring the saved session
 *  - 'signed-out' show the sign-in screen
 *  - 'signed-in'  `account` is { id, email, name, avatarUrl }
 */
export function AccountProvider({ children }) {
  const [isEnabled] = useState(isAccountsEnabled)
  const [session, setSession] = useState(() => ({
    status: isEnabled ? 'loading' : 'disabled',
    account: null,
    error: null,
  }))
  const [isRedirecting, setIsRedirecting] = useState(false)
  const { notify } = useToast()

  // Actions read the current account through a ref so they can stay stable.
  const accountRef = useRef(null)
  useLayoutEffect(() => {
    accountRef.current = session.account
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

  const signIn = useCallback(async () => {
    setIsRedirecting(true)
    setSession((current) => ({ ...current, error: null }))
    try {
      await signInWithGoogle() // the browser leaves for Google from here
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

  /** Select this account's planner on this device and say what is there. */
  const openWorkspace = useCallback(async () => {
    const account = accountRef.current
    selectStorageAccount(account.id)
    recordVisit(account.id).catch(() => {}) // best effort: only the owner's "last seen" column
    const [hasPlanner, hasDevicePlanner] = await Promise.all([hasAccountData(account.id), hasLocalUserData()])
    return { hasPlanner, hasDevicePlanner }
  }, [])

  /** Profile details saved from another device, or null. Never fails: the form falls back to the Google name. */
  const loadSavedProfile = useCallback(() => fetchAccountProfile(accountRef.current.id).catch(() => null), [])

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
      isRedirecting,
      signIn,
      signOut,
      openWorkspace,
      loadSavedProfile,
      createPlanner,
      sendFeedback,
    }),
    [session, isRedirecting, signIn, signOut, openWorkspace, loadSavedProfile, createPlanner, sendFeedback],
  )

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}
