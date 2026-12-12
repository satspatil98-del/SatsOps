import { formatShortDate, formatTime, minutesToTime, minutesSinceMidnight, toDateKey } from './dates.js'

/** What Settings says about sync when it works. */
export const SYNCED_DESCRIPTION =
  'Your planner is saved in this browser and in your account, so it’s the same on every device you sign in on.'

/** When the last sync happened, in words: 'just now', '5 min ago', 'at 9:30 am', 'on 3 Dec 2026'. */
export function describeSyncTime(lastSyncedAt, now = new Date()) {
  if (!lastSyncedAt) return ''
  const then = new Date(lastSyncedAt)
  const seconds = Math.max(0, Math.round((now.getTime() - then.getTime()) / 1000))
  if (seconds < 60) return 'just now'
  if (seconds < 60 * 60) return `${Math.floor(seconds / 60)} min ago`
  const thenKey = toDateKey(then)
  if (thenKey === toDateKey(now)) return `at ${formatTime(minutesToTime(minutesSinceMidnight(then)))}`
  return `on ${formatShortDate(thenKey)}`
}

/**
 * What the Settings sync row shows for a status from `syncService`:
 * `{ label, description, action, isBusy }`, where `action` is 'sync' (Sync now),
 * 'reload' (Reload page) or null.
 */
export function describeSyncStatus({ state, lastSyncedAt, message }, now = new Date()) {
  switch (state) {
    case 'syncing':
      return { label: 'Syncing…', description: SYNCED_DESCRIPTION, action: 'sync', isBusy: true }
    case 'synced':
      return { label: `Synced ${describeSyncTime(lastSyncedAt, now)}`.trim(), description: SYNCED_DESCRIPTION, action: 'sync', isBusy: false }
    case 'offline':
      return {
        label: 'Offline',
        description: 'Changes are saved on this device and sync with your account when you’re back online.',
        action: 'sync',
        isBusy: false,
      }
    case 'not-set-up':
      return {
        label: 'Not switched on',
        description: 'Online sync isn’t set up for this app yet, so your planner is saved in this browser only.',
        action: 'sync',
        isBusy: false,
      }
    case 'outdated':
      return {
        label: 'Update needed',
        description: 'A newer version of SatsOps saved your planner. Reload the page to keep syncing.',
        action: 'reload',
        isBusy: false,
      }
    case 'error':
      return {
        label: 'Sync failed',
        description: `${message || 'Something went wrong.'} Your changes are safe on this device.`,
        action: 'sync',
        isBusy: false,
      }
    default:
      return { label: 'This device', description: 'Your planner is saved in this browser.', action: null, isBusy: false }
  }
}
