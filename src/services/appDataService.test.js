import { describe, expect, it } from 'vitest'
import { createSeedData, SCHEMA_VERSION } from '../data/seed.js'
import {
  clearAllData,
  createAccountData,
  hasAccountData,
  hasLocalUserData,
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
    expect(migrate(v3)).toEqual({ schemaVersion: SCHEMA_VERSION, tasks: [{ id: 't1' }], deletions: {}, resetAt: null, shoppingItems: [] })
  })

  it('adds an empty Cart Compass list to a planner saved before it, keeping the schema version', () => {
    const before = { schemaVersion: SCHEMA_VERSION, profile: { theme: 'dark' }, tasks: [], deletions: {}, resetAt: null }
    expect(migrate(before)).toEqual({ ...before, shoppingItems: [] })
  })

  it('returns current data unchanged (same object)', () => {
    const current = { schemaVersion: SCHEMA_VERSION, events: [], shoppingItems: [{ id: 's1' }] }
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

    await createAccountData('abc', { start: 'fresh', details })
    expect(await hasAccountData('abc')).toBe(true)
    expect(await hasAccountData('xyz')).toBe(false)
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('starts fresh with an empty planner and the chosen details and theme', async () => {
    window.localStorage.setItem(THEME_HINT_KEY, 'dark')
    const data = await createAccountData('abc', { start: 'fresh', details })
    expect(data.schemaVersion).toBe(SCHEMA_VERSION)
    for (const collection of ['tasks', 'fixedEvents', 'events', 'habits', 'goals', 'xpEvents', 'userAchievements']) {
      expect(data[collection]).toEqual([])
    }
    expect(data.profile).toMatchObject({ ...details, theme: 'dark' })
    expect(stored(storageKeyFor('abc'))).toEqual(data)
  })

  it('starts with the sample week under the person’s own name', async () => {
    const data = await createAccountData('abc', { start: 'sample', details })
    expect(data.tasks.length).toBeGreaterThan(0)
    expect(data.profile.name).toBe('Priya Sharma')
  })

  it('can keep the planner already on this device, upgrading it and freeing the old key', async () => {
    const old = { ...createSeedData(), schemaVersion: 2 }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(old))
    expect(await hasLocalUserData()).toBe(true)

    const data = await createAccountData('abc', { start: 'device', details })
    expect(data.schemaVersion).toBe(SCHEMA_VERSION)
    expect(data.tasks).toHaveLength(old.tasks.length)
    expect(data.profile.name).toBe('Priya Sharma')
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(await hasLocalUserData()).toBe(false)
  })

  it('refuses to keep device data it cannot read', async () => {
    await expect(createAccountData('abc', { start: 'device', details })).rejects.toThrow(/couldn’t be read/)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1 }))
    await expect(createAccountData('abc', { start: 'device', details })).rejects.toThrow(/couldn’t be read/)
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull()
  })

  it('reads, resets and clears the selected account only, keeping its profile', async () => {
    await createAccountData('abc', { start: 'fresh', details })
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

