import { describe, expect, it } from 'vitest'
import { createSeedData, SCHEMA_VERSION } from '../data/seed.js'
import {
  clearAllData,
  createAccountData,
  hasAccountData,
  loadAppData,
  migrate,
  resetToSampleData,
} from './appDataService.js'
import { selectStorageAccount, storageKeyFor, STORAGE_KEY, THEME_HINT_KEY } from './storage.js'

const details = { name: 'Priya Sharma', occupationType: 'professional', occupationLabel: 'Analyst', dayStart: '06:30', dayEnd: '22:00' }
const stored = (key) => JSON.parse(window.localStorage.getItem(key))

describe('migrate', () => {
  it('upgrades v1 data by adding an empty events list', () => {
    const v1 = { schemaVersion: 1, tasks: [{ id: 't1' }] }
    const migrated = migrate(v1)
    expect(migrated.events).toEqual([])
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION)
  })

  it('upgrades v2 data by recording where each item came from', () => {
    const v2 = {
      schemaVersion: 2,
      tasks: [
        { id: 't1', notes: 'Due by 5:00 pm. Added from a photo.' },
        { id: 't2', notes: '' },
      ],
      events: [{ id: 'e1', source: 'photo' }, { id: 'e2' }],
      fixedEvents: [{ id: 'f1', source: 'manual' }],
    }
    const migrated = migrate(v2)
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION)
    expect(migrated.tasks.map(({ source, sourceFile }) => [source, sourceFile])).toEqual([
      ['photo', null],
      ['manual', null],
    ])
    expect(migrated.events.map(({ source, sourceFile }) => [source, sourceFile])).toEqual([
      ['photo', null],
      ['manual', null],
    ])
    expect(migrated.fixedEvents[0]).toEqual({ id: 'f1', source: 'manual', sourceFile: null })
  })

  it('upgrades v3 data so sync can remember deletions and resets', () => {
    const v3 = { schemaVersion: 3, tasks: [{ id: 't1' }] }
    expect(migrate(v3)).toEqual({ schemaVersion: SCHEMA_VERSION, tasks: [{ id: 't1' }], deletions: {}, resetAt: null, shoppingItems: [], expenses: [] })
  })

  it('adds empty Cart Compass and Burn Rate lists to a planner saved before them, keeping the schema version', () => {
    const before = { schemaVersion: SCHEMA_VERSION, profile: { theme: 'dark' }, tasks: [], deletions: {}, resetAt: null }
    expect(migrate(before)).toEqual({ ...before, shoppingItems: [], expenses: [] })
    const withShopping = { ...before, shoppingItems: [{ id: 's1' }] }
    expect(migrate(withShopping)).toEqual({ ...withShopping, expenses: [] })
  })

  it('returns current data unchanged (same object)', () => {
    const current = { schemaVersion: SCHEMA_VERSION, events: [], shoppingItems: [{ id: 's1' }], expenses: [{ id: 'x1' }] }
    expect(migrate(current)).toBe(current)
  })

  it('returns null for versions it cannot upgrade', () => {
    expect(migrate({ schemaVersion: 0 })).toBeNull()
    expect(migrate({ schemaVersion: SCHEMA_VERSION + 1 })).toBeNull()
  })
})

describe('loadAppData', () => {
  it('refuses to overwrite data from a newer schema', async () => {
    const { loadAppData } = await import('./appDataService.js')
    const newer = { schemaVersion: SCHEMA_VERSION + 1, tasks: [{ id: 'keep-me' }] }
    window.localStorage.setItem('satsops:v1', JSON.stringify(newer))
    await expect(loadAppData()).rejects.toThrow(/newer version/)
    expect(JSON.parse(window.localStorage.getItem('satsops:v1'))).toEqual(newer)
  })

  it('migrates and saves v1 data', async () => {
    const { loadAppData } = await import('./appDataService.js')
    window.localStorage.setItem('satsops:v1', JSON.stringify({ schemaVersion: 1, tasks: [] }))
    const data = await loadAppData()
    expect(data.events).toEqual([])
    expect(JSON.parse(window.localStorage.getItem('satsops:v1')).schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe('accounts on this device', () => {
  it('keeps each account’s planner under its own key', async () => {
    expect(storageKeyFor(null)).toBe(STORAGE_KEY)
    expect(storageKeyFor('abc')).toBe(`${STORAGE_KEY}:abc`)
    expect(await hasAccountData('abc')).toBe(false)

    await createAccountData('abc', { details })
    expect(await hasAccountData('abc')).toBe(true)
    expect(await hasAccountData('xyz')).toBe(false)
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('starts fresh with an empty planner and the chosen details and theme', async () => {
    window.localStorage.setItem(THEME_HINT_KEY, 'dark')
    const data = await createAccountData('abc', { details })
    expect(data.schemaVersion).toBe(SCHEMA_VERSION)
    for (const collection of ['tasks', 'fixedEvents', 'events', 'habits', 'goals', 'xpEvents', 'userAchievements']) {
      expect(data[collection]).toEqual([])
    }
    expect(data.profile).toMatchObject({ ...details, theme: 'dark' })
    expect(stored(storageKeyFor('abc'))).toEqual(data)
  })

  it('never starts an account with the sample week or this browser’s older planner', async () => {
    // A planner from before accounts existed (here, the sample week) stays where it is, unused.
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(createSeedData()))
    const data = await createAccountData('abc', { details })
    for (const collection of ['tasks', 'fixedEvents', 'events', 'habits', 'goals', 'xpEvents', 'userAchievements', 'shoppingItems']) {
      expect(data[collection]).toEqual([])
    }
    expect(data.profile.name).toBe('Priya Sharma')
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull()
  })

  it('reads, resets and clears the selected account only, keeping its profile', async () => {
    await createAccountData('abc', { details })
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(createSeedData()))
    selectStorageAccount('abc')

    expect((await loadAppData()).profile.name).toBe('Priya Sharma')

    const sample = await resetToSampleData()
    expect(sample.tasks.length).toBeGreaterThan(0)
    expect(sample.resetAt).toEqual(expect.any(String)) // other devices drop what they had before
    expect(sample.profile).toMatchObject(details)

    const cleared = await clearAllData()
    expect(cleared.tasks).toEqual([])
    expect(cleared.profile).toMatchObject(details)
    expect(stored(STORAGE_KEY).profile.name).toBe('Aarav Mehta')
  })

  it('remembers the theme for the next page load', async () => {
    await loadAppData()
    expect(window.localStorage.getItem(THEME_HINT_KEY)).toBe('light')
  })
})

