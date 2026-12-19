import { describe, expect, it } from 'vitest'
import {
  DELETION_MEMORY_DAYS,
  forgetOldDeletions,
  isSamePlanner,
  itemCollections,
  laterStamp,
  mergePlanners,
  recordChanges,
  stableStringify,
  stampOf,
} from './plannerSync.js'

const T = (minute) => `2026-12-11T09:${String(minute).padStart(2, '0')}:00.000Z`
const NOW = new Date('2026-12-11T10:00:00.000Z')

const task = (id, title, minute, extra = {}) => ({ id, title, createdAt: T(0), updatedAt: T(minute), ...extra })
const xp = (id, amount, minute) => ({ id, amount, occurredAt: T(minute) })

const planner = (fields = {}) => ({
  schemaVersion: 4,
  profile: { id: 'p', name: 'Priya', theme: 'light', updatedAt: T(0) },
  tasks: [],
  events: [],
  xpEvents: [],
  deletions: {},
  resetAt: null,
  ...fields,
})

const titles = (data) => data.tasks.map((item) => item.title)

describe('stampOf', () => {
  it('uses the last change, then creation, then when XP or an achievement happened', () => {
    expect(stampOf({ updatedAt: T(5), createdAt: T(1) })).toBe(T(5))
    expect(stampOf({ createdAt: T(1) })).toBe(T(1))
    expect(stampOf({ occurredAt: T(2) })).toBe(T(2))
    expect(stampOf({ unlockedAt: T(3) })).toBe(T(3))
    expect(stampOf({})).toBe('')
    expect(stampOf(null)).toBe('')
  })
})

describe('itemCollections', () => {
  it('finds every top-level list on either side', () => {
    expect(itemCollections({ tasks: [], profile: {}, deletions: {} }, { goals: [], schemaVersion: 4 }, null).sort()).toEqual([
      'goals',
      'tasks',
    ])
  })
})

describe('stableStringify', () => {
  it('ignores the order of object keys but not of list items', () => {
    expect(stableStringify({ b: 1, a: { d: [2, 1], c: null } })).toBe(stableStringify({ a: { c: null, d: [2, 1] }, b: 1 }))
    expect(stableStringify([1, 2])).not.toBe(stableStringify([2, 1]))
    expect(isSamePlanner({ a: 1, b: undefined }, { a: 1 })).toBe(true)
  })
})

describe('forgetOldDeletions', () => {
  it('keeps deletions inside the memory window', () => {
    const old = new Date(NOW.getTime() - (DELETION_MEMORY_DAYS + 1) * 86_400_000).toISOString()
    expect(forgetOldDeletions({ 'tasks:a': old, 'tasks:b': T(30) }, NOW)).toEqual({ 'tasks:b': T(30) })
    expect(forgetOldDeletions(undefined, NOW)).toEqual({})
  })
})

describe('laterStamp', () => {
  it('is now, or just after the previous stamp when the clock is behind it', () => {
    expect(laterStamp(T(5), NOW)).toBe(NOW.toISOString())
    expect(laterStamp('2026-12-11T11:00:00.000Z', NOW)).toBe('2026-12-11T11:00:00.001Z')
    expect(laterStamp(NOW.toISOString(), NOW)).toBe('2026-12-11T10:00:00.001Z')
    expect(laterStamp(null, NOW)).toBe(NOW.toISOString())
  })
})

describe('recordChanges', () => {
  it('stamps an item changed without a new updatedAt and leaves the rest alone', () => {
    const before = planner({ tasks: [task('a', 'Essay', 1), task('b', 'Deck', 1)] })
    const after = structuredClone(before)
    after.tasks[0].title = 'Essay draft'
    recordChanges(before, after, NOW)
    expect(after.tasks[0].updatedAt).toBe(NOW.toISOString())
    expect(after.tasks[1].updatedAt).toBe(T(1))
  })

  it('keeps a stamp the change already set', () => {
    const before = planner({ tasks: [task('a', 'Essay', 1)] })
    const after = structuredClone(before)
    Object.assign(after.tasks[0], { title: 'Essay draft', updatedAt: T(40) })
    recordChanges(before, after, NOW)
    expect(after.tasks[0].updatedAt).toBe(T(40))
  })

  it('counts a change as newer than the version it replaces, even in the same millisecond', () => {
    const before = planner({ tasks: [task('a', 'Essay', 0)], profile: { id: 'p', theme: 'light', updatedAt: NOW.toISOString() } })
    before.tasks[0].updatedAt = NOW.toISOString()
    const after = structuredClone(before)
    Object.assign(after.tasks[0], { title: 'Essay draft', updatedAt: NOW.toISOString() }) // what patchItem does
    after.profile.theme = 'dark'
    recordChanges(before, after, NOW)
    expect(after.tasks[0].updatedAt).toBe('2026-12-11T10:00:00.001Z')
    expect(after.profile.updatedAt).toBe('2026-12-11T10:00:00.001Z')
  })

  it('counts a change as newer when this device’s clock is behind the last edit', () => {
    const ahead = '2026-12-11T10:30:00.000Z' // edited on a device whose clock is fast
    const before = planner({ tasks: [task('a', 'Essay', 0, { updatedAt: ahead }), task('b', 'Deck', 0, { updatedAt: ahead })] })
    const after = structuredClone(before)
    after.tasks[0].title = 'Essay draft'
    after.tasks.pop()
    recordChanges(before, after, NOW)
    expect(after.tasks[0].updatedAt).toBe('2026-12-11T10:30:00.001Z')
    expect(after.deletions).toEqual({ 'tasks:b': ahead }) // still beats the last edit
  })

  it('notes removed items so other devices drop them too', () => {
    const before = planner({ tasks: [task('a', 'Essay', 1), task('b', 'Deck', 1)], xpEvents: [xp('x1', 10, 1)] })
    const after = structuredClone(before)
    after.tasks = after.tasks.filter((item) => item.id !== 'b')
    recordChanges(before, after, NOW)
    expect(after.deletions).toEqual({ 'tasks:b': NOW.toISOString() })
  })

  it('forgets the deletion when an item is brought back', () => {
    const removed = task('b', 'Deck', 1)
    const before = planner({ deletions: { 'tasks:b': T(30) } })
    const after = structuredClone(before)
    after.tasks.push(structuredClone(removed))
    recordChanges(before, after, NOW)
    expect(after.deletions).toEqual({})
    expect(after.tasks[0].updatedAt).toBe(NOW.toISOString())
  })

  it('stamps the profile when it changes', () => {
    const before = planner()
    const after = structuredClone(before)
    after.profile.theme = 'dark'
    recordChanges(before, after, NOW)
    expect(after.profile.updatedAt).toBe(NOW.toISOString())
  })

  it('adds an empty deletions list to older data', () => {
    const before = { schemaVersion: 4, tasks: [] }
    const after = { schemaVersion: 4, tasks: [] }
    recordChanges(before, after, NOW)
    expect(after.deletions).toEqual({})
  })
})

describe('mergePlanners', () => {
  it('returns the other copy when one is missing', () => {
    const data = planner()
    expect(mergePlanners(data, null)).toBe(data)
    expect(mergePlanners(null, data)).toBe(data)
  })

  it('combines items added on each device', () => {
    const local = planner({ tasks: [task('a', 'Essay', 1)], xpEvents: [xp('x1', 10, 1)] })
    const remote = planner({ tasks: [task('b', 'Exam prep', 2)], xpEvents: [xp('x2', 20, 2)] })
    const merged = mergePlanners(local, remote, { now: NOW })
    expect(titles(merged)).toEqual(['Exam prep', 'Essay'])
    expect(merged.xpEvents.map((entry) => entry.id)).toEqual(['x2', 'x1'])
  })

  it('keeps the newer change to the same item', () => {
    const local = planner({ tasks: [task('a', 'Essay (mine)', 5)] })
    const remote = planner({ tasks: [task('a', 'Essay (other device)', 3)] })
    expect(titles(mergePlanners(local, remote, { now: NOW }))).toEqual(['Essay (mine)'])
    expect(titles(mergePlanners(remote, local, { now: NOW }))).toEqual(['Essay (mine)'])
  })

  it('keeps the online copy on a tie', () => {
    const local = planner({ tasks: [task('a', 'Here', 5)] })
    const remote = planner({ tasks: [task('a', 'Online', 5)] })
    expect(titles(mergePlanners(local, remote, { now: NOW }))).toEqual(['Online'])
  })

  it('drops an item deleted on another device', () => {
    const local = planner({ tasks: [task('a', 'Essay', 1), task('b', 'Deck', 1)] })
    const remote = planner({ tasks: [task('a', 'Essay', 1)], deletions: { 'tasks:b': T(10) } })
    const merged = mergePlanners(local, remote, { now: NOW })
    expect(titles(merged)).toEqual(['Essay'])
    expect(merged.deletions).toEqual({ 'tasks:b': T(10) })
  })

  it('keeps an item edited after it was deleted elsewhere', () => {
    const local = planner({ tasks: [task('b', 'Deck v2', 20)] })
    const remote = planner({ deletions: { 'tasks:b': T(10) } })
    expect(titles(mergePlanners(local, remote, { now: NOW }))).toEqual(['Deck v2'])
  })

  it('keeps the newer profile', () => {
    const local = planner({ profile: { id: 'p', theme: 'dark', updatedAt: T(9) } })
    const remote = planner({ profile: { id: 'p', theme: 'light', updatedAt: T(4) } })
    expect(mergePlanners(local, remote, { now: NOW }).profile.theme).toBe('dark')
    expect(mergePlanners(remote, local, { now: NOW }).profile.theme).toBe('dark')
  })

  it('after "Clear everything" elsewhere, keeps only what this device added later', () => {
    const local = planner({
      tasks: [task('old', 'Old task', 1), task('new', 'Added offline after the clear', 40)],
      xpEvents: [xp('x-old', 10, 1), xp('x-new', 5, 41)],
    })
    const remote = planner({ resetAt: T(30), tasks: [task('fresh', 'First task after the clear', 35)] })
    const merged = mergePlanners(local, remote, { now: NOW })
    expect(titles(merged)).toEqual(['First task after the clear', 'Added offline after the clear'])
    expect(merged.xpEvents.map((entry) => entry.id)).toEqual(['x-new'])
    expect(merged.resetAt).toBe(T(30))
  })

  it('keeps everything on the side that was reset, even sample XP dated in the past', () => {
    const local = planner({ resetAt: T(30), xpEvents: [xp('sample', 100, 0)], tasks: [task('s', 'Sample task', 30)] })
    const remote = planner({ tasks: [task('old', 'Before the reset', 10)] })
    const merged = mergePlanners(local, remote, { now: NOW })
    expect(titles(merged)).toEqual(['Sample task'])
    expect(merged.xpEvents.map((entry) => entry.id)).toEqual(['sample'])
  })

  it('ends with the same planner on every device, whichever syncs first', () => {
    // Two devices make different changes while offline, then each syncs with the online copy.
    const start = planner({ tasks: [task('a', 'Essay', 1), task('b', 'Deck', 1)] })
    const phone = structuredClone(start)
    phone.tasks[0] = task('a', 'Essay (phone edit)', 20)
    phone.tasks.push(task('c', 'Call mentor', 21))
    const laptop = structuredClone(start)
    laptop.tasks = laptop.tasks.filter((item) => item.id !== 'b')
    laptop.deletions = { 'tasks:b': T(22) }
    laptop.events.push({ id: 'e1', title: 'Finance exam', createdAt: T(23), updatedAt: T(23) })

    let cloud = start
    cloud = mergePlanners(phone, cloud, { now: NOW }) // the phone syncs and uploads
    const laptopNow = mergePlanners(laptop, cloud, { now: NOW }) // the laptop syncs and uploads
    cloud = laptopNow
    const phoneNow = mergePlanners(phone, cloud, { now: NOW }) // the phone pulls again

    expect(isSamePlanner(phoneNow, laptopNow)).toBe(true)
    expect(titles(phoneNow)).toEqual(['Essay (phone edit)', 'Call mentor'])
    expect(phoneNow.events.map((item) => item.title)).toEqual(['Finance exam'])
    // Syncing again changes nothing, so the devices stop uploading.
    expect(isSamePlanner(mergePlanners(phoneNow, cloud, { now: NOW }), cloud)).toBe(true)
  })

  it('carries a list an older copy of the app doesn’t know, so new lists need no schema version', () => {
    const item = (id, title, minute) => ({ id, title, createdAt: T(0), updatedAt: T(minute) })
    // The phone runs the version before Cart Compass: its planner has no shopping list.
    const phone = planner({ tasks: [task('a', 'Essay', 1)] })
    const cloud = planner({ shoppingItems: [item('s1', 'Shoes', 2), item('s2', 'Charger', 2)] })
    const phoneNow = mergePlanners(phone, cloud, { now: NOW })
    expect(phoneNow.shoppingItems.map((entry) => entry.title)).toEqual(['Shoes', 'Charger'])

    // A change made on that phone keeps the list as it is …
    const edited = recordChanges(phoneNow, { ...structuredClone(phoneNow), tasks: [task('a', 'Essay v2', 1)] }, NOW)
    expect(edited.shoppingItems).toEqual(phoneNow.shoppingItems)
    // … and a deletion made on the laptop still reaches it.
    const laptop = recordChanges(cloud, { ...structuredClone(cloud), shoppingItems: [cloud.shoppingItems[1]] }, NOW)
    expect(mergePlanners(edited, laptop, { now: NOW }).shoppingItems.map((entry) => entry.title)).toEqual(['Charger'])
  })

  it('forgets very old deletions', () => {
    const old = new Date(NOW.getTime() - (DELETION_MEMORY_DAYS + 5) * 86_400_000).toISOString()
    const merged = mergePlanners(planner({ deletions: { 'tasks:z': old } }), planner(), { now: NOW })
    expect(merged.deletions).toEqual({})
  })
})
