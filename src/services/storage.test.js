import { describe, expect, it, vi } from 'vitest'
import { createEmptyData } from '../data/seed.js'
import {
  forgetAccount,
  insertItem,
  LAST_ACCOUNT_KEY,
  patchItem,
  readDb,
  readLastAccount,
  removeWhere,
  selectStorageAccount,
  storageKeyFor,
  watchDbWrites,
  writeAccountDb,
  writeDb,
  writeLastAccount,
} from './storage.js'

describe('last account on this device', () => {
  it('is empty until someone signs in', () => {
    expect(readLastAccount()).toBeNull()
  })

  it('keeps only the email and name', () => {
    writeLastAccount({ id: 'acc-priya', email: 'priya@example.com', name: 'Priya Sharma', avatarUrl: 'https://example.com/p.png' })
    expect(JSON.parse(window.localStorage.getItem(LAST_ACCOUNT_KEY))).toEqual({ email: 'priya@example.com', name: 'Priya Sharma' })
    expect(readLastAccount()).toEqual({ email: 'priya@example.com', name: 'Priya Sharma' })
  })

  it('ignores damaged values', () => {
    window.localStorage.setItem(LAST_ACCOUNT_KEY, '{not json')
    expect(readLastAccount()).toBeNull()
    window.localStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify({ name: 'No email' }))
    expect(readLastAccount()).toBeNull()
    window.localStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify({ email: 'priya@example.com', name: 42 }))
    expect(readLastAccount()).toEqual({ email: 'priya@example.com', name: '' })
  })
})

describe('forgetting a deleted account', () => {
  it('removes its planner and its “Continue as” here, and nothing else', () => {
    writeAccountDb('acc-priya', createEmptyData())
    writeAccountDb('acc-ravi', createEmptyData())
    writeLastAccount({ email: 'priya@example.com', name: 'Priya Sharma' })
    forgetAccount('acc-priya', 'priya@example.com')
    expect(window.localStorage.getItem(storageKeyFor('acc-priya'))).toBeNull()
    expect(window.localStorage.getItem(storageKeyFor('acc-ravi'))).not.toBeNull()
    expect(readLastAccount()).toBeNull()
  })

  it('keeps “Continue as” for someone else who signed in here later', () => {
    writeLastAccount({ email: 'ravi@example.com', name: 'Ravi' })
    forgetAccount('acc-priya', 'priya@example.com')
    expect(readLastAccount()).toEqual({ email: 'ravi@example.com', name: 'Ravi' })
  })
})

describe('planner writes', () => {
  const task = (id) => ({ id, title: id, createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z' })

  it('notes deleted items and stamps changed ones, so other devices can follow', async () => {
    writeDb({ ...createEmptyData(), tasks: [task('a'), task('b')] })
    await patchItem('tasks', 'a', { title: 'Essay draft' })
    await removeWhere('tasks', (item) => item.id === 'b')

    const db = readDb()
    expect(db.tasks.map((item) => item.title)).toEqual(['Essay draft'])
    expect(db.tasks[0].updatedAt > '2026-12-01T09:00:00.000Z').toBe(true)
    expect(Object.keys(db.deletions)).toEqual(['tasks:b'])
  })

  it('tells listeners which account changed and whether sync did it', async () => {
    const listener = vi.fn()
    const stop = watchDbWrites(listener)
    selectStorageAccount('acc-1')
    writeDb(createEmptyData())
    await insertItem('tasks', task('a'))
    writeAccountDb('acc-2', createEmptyData(), 'sync')
    stop()
    writeDb(createEmptyData())

    expect(listener.mock.calls.map(([change]) => change)).toEqual([
      { accountId: 'acc-1', origin: 'app' },
      { accountId: 'acc-1', origin: 'app' },
      { accountId: 'acc-2', origin: 'sync' },
    ])
  })
})
