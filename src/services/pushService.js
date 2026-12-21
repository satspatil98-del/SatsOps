import { isIosDevice } from '../lib/install.js'

/**
 * This device's side of reminders: notification permission, the service
 * worker (`public/sw.js`) and the browser's push subscription. Nothing here
 * talks to Supabase (see reminderService).
 */

const SCOPE = import.meta.env.BASE_URL
const WORKER_URL = `${SCOPE}sw.js`
/** How long the browser's push service may take to answer (some never do). */
const SUBSCRIBE_TIMEOUT_MS = 20_000

/** Whether this browser can receive reminders while SatsOps is closed. */
export function canUsePush() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

/** 'granted', 'denied' or 'default' (not asked yet). */
export function getNotificationPermission() {
  return typeof Notification === 'undefined' ? 'default' : Notification.permission
}

/** Facts about this device for `getReminderMode`. */
export function describeDevice() {
  return {
    canPush: canUsePush(),
    isIos: isIosDevice(navigator),
    isStandalone: window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    permission: getNotificationPermission(),
  }
}

/** Ask to show notifications. Call it straight from a tap: browsers only ask then. */
export function requestNotificationPermission() {
  return Notification.requestPermission()
}

async function getRegistration() {
  return canUsePush() ? navigator.serviceWorker.getRegistration(SCOPE) : undefined
}

/** This device's push subscription, or null when reminders are off here. */
export async function getDeviceSubscription() {
  const registration = await getRegistration()
  return registration ? registration.pushManager.getSubscription() : null
}

function toBytes(base64Url) {
  const base64 = base64Url.replaceAll('-', '+').replaceAll('_', '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

function sameKey(a, b) {
  if (!a || a.byteLength !== b.byteLength) return false
  const left = new Uint8Array(a)
  return left.every((byte, index) => byte === b[index])
}

/**
 * Subscribe this device to pushes signed with `publicKey` (base64url), after
 * permission was granted. Resolves with `{ endpoint, p256dh, auth }`.
 */
export async function subscribeDevice(publicKey) {
  await navigator.serviceWorker.register(WORKER_URL, { scope: SCOPE })
  const registration = await navigator.serviceWorker.ready
  const applicationServerKey = toBytes(publicKey)
  const existing = await registration.pushManager.getSubscription()
  if (existing && !sameKey(existing.options?.applicationServerKey, applicationServerKey)) await existing.unsubscribe()
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('This browser’s notification service didn’t answer. Check your connection and try again.')),
      SUBSCRIBE_TIMEOUT_MS,
    )
  })
  try {
    const subscription = await Promise.race([registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }), timeout])
    return toDeviceRow(subscription)
  } finally {
    clearTimeout(timer)
  }
}

/** `{ endpoint, p256dh, auth }` for a subscription. */
export function toDeviceRow(subscription) {
  const { endpoint, keys } = subscription.toJSON()
  return { endpoint, p256dh: keys.p256dh, auth: keys.auth }
}

/** Stop pushes to this device. Resolves with the endpoint it had, or null. */
export async function unsubscribeDevice() {
  const subscription = await getDeviceSubscription()
  if (!subscription) return null
  await subscription.unsubscribe()
  return subscription.endpoint
}
