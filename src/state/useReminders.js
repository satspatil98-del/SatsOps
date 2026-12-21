import { useCallback, useEffect, useState } from 'react'
import { BellOff, BellRing, Send } from 'lucide-react'
import { useToast } from '../components/ui/toast/useToast.js'
import { formatLead, getReminderMode, getReminderSettings } from '../lib/reminders.js'
import { describeDevice, getDeviceSubscription, requestNotificationPermission, subscribeDevice } from '../services/pushService.js'
import {
  fetchPushPublicKey,
  forgetThisDevice,
  refreshReminders,
  RemindersNotSetUpError,
  saveDevice,
  sendTestReminder,
} from '../services/reminderService.js'
import { useAccount, useAppActions, useProfile } from './hooks.js'

/** Look at this device and at whether the account side is set up. */
async function checkReminders() {
  const device = describeDevice()
  const subscription = device.canPush ? await getDeviceSubscription().catch(() => null) : null
  const mode = getReminderMode({ ...device, isSubscribed: Boolean(subscription) })
  try {
    await fetchPushPublicKey()
    return { status: 'ready', mode }
  } catch (error) {
    // Offline is not "not set up": show the card, and turning on says what went wrong.
    return { status: error instanceof RemindersNotSetUpError ? 'not-set-up' : 'ready', mode }
  }
}

/**
 * Reminders for the Settings card (signed in only).
 * - `status`: 'checking', 'not-set-up' (Supabase doesn't have reminders yet:
 *   show nothing) or 'ready'
 * - `mode`: this device, from `getReminderMode` ('unsupported', 'home-screen',
 *   'blocked', 'off' or 'on')
 * - `settings`: the account's choices `{ isOn, leadMinutes, includeClasses }`
 * - actions `turnOn` (call it straight from the tap: the browser asks for
 *   permission), `turnOff`, `sendTest`, `setLeadMinutes`, `setIncludeClasses`
 */
export function useReminders() {
  const isSignedIn = useAccount().status === 'signed-in'
  const settings = getReminderSettings(useProfile())
  const { setReminderSettings } = useAppActions()
  const { notify } = useToast()
  const [state, setState] = useState({ status: 'checking', mode: 'off' })
  const [isBusy, setIsBusy] = useState(false)
  const { leadMinutes } = settings

  useEffect(() => {
    if (!isSignedIn) return undefined
    let isActive = true
    checkReminders().then((next) => isActive && setState(next))
    return () => {
      isActive = false
    }
  }, [isSignedIn])

  const setMode = (mode) => setState((current) => ({ ...current, mode }))

  const turnOn = useCallback(async () => {
    setIsBusy(true)
    try {
      const permission = await requestNotificationPermission()
      if (permission !== 'granted') {
        setMode(permission === 'denied' ? 'blocked' : 'off')
        notify({ title: 'Reminders are still off', description: 'Allow notifications when your browser asks, to get reminders here.' })
        return
      }
      const publicKey = await fetchPushPublicKey()
      await saveDevice(await subscribeDevice(publicKey))
      await setReminderSettings({ isOn: true })
      refreshReminders()
      setMode('on')
      notify({
        title: 'Reminders are on',
        description: `This device will get a notification ${formatLead(leadMinutes)} your exams and events.`,
        icon: BellRing,
      })
    } catch (error) {
      notify({ title: 'Reminders didn’t turn on', description: error.message, tone: 'danger' })
    } finally {
      setIsBusy(false)
    }
  }, [leadMinutes, notify, setReminderSettings])

  const turnOff = useCallback(async () => {
    setIsBusy(true)
    try {
      const remaining = await forgetThisDevice()
      if (remaining === 0) await setReminderSettings({ isOn: false })
      setMode('off')
      notify({ title: 'Reminders are off on this device', icon: BellOff })
    } catch (error) {
      notify({ title: 'Reminders are still on', description: error.message, tone: 'danger' })
    } finally {
      setIsBusy(false)
    }
  }, [notify, setReminderSettings])

  const sendTest = useCallback(async () => {
    setIsBusy(true)
    try {
      const devices = await sendTestReminder()
      notify({
        title: 'Test reminder on its way',
        description: devices > 1 ? `It should reach your ${devices} devices within a minute.` : 'It should arrive within a minute.',
        icon: Send,
      })
    } catch (error) {
      notify({ title: 'The test wasn’t sent', description: error.message, tone: 'danger' })
    } finally {
      setIsBusy(false)
    }
  }, [notify])

  const setLeadMinutes = useCallback((minutes) => setReminderSettings({ leadMinutes: minutes }), [setReminderSettings])
  const setIncludeClasses = useCallback((includeClasses) => setReminderSettings({ includeClasses }), [setReminderSettings])

  return { ...state, settings, isBusy, turnOn, turnOff, sendTest, setLeadMinutes, setIncludeClasses }
}
