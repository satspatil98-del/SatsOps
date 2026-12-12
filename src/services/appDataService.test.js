import { describe, expect, it } from 'vitest'
import { SCHEMA_VERSION } from '../data/seed.js'
import { migrate } from './appDataService.js'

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
    expect(migrated.schemaVersion).toBe(3)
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

  it('returns current data unchanged (same object)', () => {
    const current = { schemaVersion: SCHEMA_VERSION, events: [] }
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
