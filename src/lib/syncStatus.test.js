import { describe, expect, it } from 'vitest'
import { describeSyncStatus, describeSyncTime, SYNCED_DESCRIPTION } from './syncStatus.js'

const NOW = new Date(2026, 11, 11, 10, 0, 0)
const ago = (seconds) => new Date(NOW.getTime() - seconds * 1000).toISOString()

describe('describeSyncTime', () => {
  it('says how long ago, then the time, then the date', () => {
    expect(describeSyncTime(ago(20), NOW)).toBe('just now')
    expect(describeSyncTime(ago(5 * 60 + 10), NOW)).toBe('5 min ago')
    expect(describeSyncTime(new Date(2026, 11, 11, 7, 5).toISOString(), NOW)).toMatch(/^at 7:05\sam$/i)
    expect(describeSyncTime(new Date(2026, 11, 3, 18, 0).toISOString(), NOW)).toBe('on 3 Dec 2026')
    expect(describeSyncTime(null, NOW)).toBe('')
  })

  it('treats a clock slightly ahead as just now', () => {
    expect(describeSyncTime(ago(-30), NOW)).toBe('just now')
  })
})

describe('describeSyncStatus', () => {
  it('shows when it last synced and offers Sync now', () => {
    expect(describeSyncStatus({ state: 'synced', lastSyncedAt: ago(5), message: null }, NOW)).toEqual({
      label: 'Synced just now',
      description: SYNCED_DESCRIPTION,
      action: 'sync',
      isBusy: false,
    })
  })

  it('is busy while syncing', () => {
    expect(describeSyncStatus({ state: 'syncing' }, NOW)).toMatchObject({ label: 'Syncing…', isBusy: true })
  })

  it('explains offline, missing setup, an outdated page and failures', () => {
    expect(describeSyncStatus({ state: 'offline' }, NOW)).toMatchObject({ label: 'Offline', action: 'sync' })
    expect(describeSyncStatus({ state: 'not-set-up' }, NOW).description).toMatch(/this browser only/)
    expect(describeSyncStatus({ state: 'outdated' }, NOW)).toMatchObject({ label: 'Update needed', action: 'reload' })
    expect(describeSyncStatus({ state: 'error', message: 'We couldn’t save your planner: boom.' }, NOW).description).toBe(
      'We couldn’t save your planner: boom. Your changes are safe on this device.',
    )
  })

  it('falls back to this device when sync is off', () => {
    expect(describeSyncStatus({ state: 'off' }, NOW)).toMatchObject({ label: 'This device', action: null })
  })
})
