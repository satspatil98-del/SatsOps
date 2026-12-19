import { useCallback, useSyncExternalStore } from 'react'
import { getInstallMode, isIosDevice } from '../lib/install.js'

/*
 * The browser's install offer. Chrome fires `beforeinstallprompt` once a visitor has used the page for a
 * little while; the event is kept here (from the first import, in main.jsx) so a button can open the
 * dialog later. It isn't cancelled, so Chrome can still show its own install bar on Android.
 */
let state = { promptEvent: null, wasInstalled: false }
const listeners = new Set()

function setState(next) {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => setState({ promptEvent: event }))
  window.addEventListener('appinstalled', () => setState({ promptEvent: null, wasInstalled: true }))
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const getSnapshot = () => state

const isStandalone = () =>
  Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches) || window.navigator.standalone === true

/** `{ mode, install }`: see getInstallMode for the modes; install() opens the browser's dialog. */
export function useInstallApp() {
  const { promptEvent, wasInstalled } = useSyncExternalStore(subscribe, getSnapshot)
  const mode = getInstallMode({
    isStandalone: isStandalone(),
    wasInstalled,
    canPrompt: Boolean(promptEvent),
    isIos: isIosDevice(window.navigator),
  })

  /** Resolves true when the person chose Install. A dialog can be shown only once per offer. */
  const install = useCallback(async () => {
    const event = state.promptEvent
    if (!event) return false
    setState({ promptEvent: null })
    try {
      await event.prompt()
      const choice = await event.userChoice
      return choice?.outcome === 'accepted'
    } catch {
      return false
    }
  }, [])

  return { mode, install }
}
