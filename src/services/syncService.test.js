import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyData, SCHEMA_VERSION } from '../data/seed.js'
import * as cloud from './cloudPlannerService.js'
import { clearAllData, watchPlannerChanges } from './appDataService.js'
import { updateProfile } from './profileService.js'
import { createTask, setOccurrenceCompleted } from './tasksService.js'
import { createShoppingItem, deleteShoppingItem, setShoppingItemBought, updateShoppingItem } from './shoppingService.js'
import { insertItem, readAccountDb, removeWhere, selectStorageAccount, writeAccountDb } from './storage.js'
import { flushSync, getSyncStatus, startSync, stopSync, syncNow } from './syncService.js'

/** Each account's online copy, kept in memory: no request leaves the test. */
const rows = new Map()

vi.mock('./cloudPlannerService.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    fetchCloudPlanner: vi.fn(),
    fetchCloudRevision: vi.fn(),
    createCloudPlanner: vi.fn(),
    updateCloudPlanner: vi.fn(),
  }
})

const ACCOUNT = 'acc-priya'

/** Priya's online copy (`{ data, revision }` or null). */
const online = {
  get row() {
    return rows.get(ACCOUNT) ?? null
  },
  set row(value) {
    rows.set(ACCOUNT, value)
  },
}
const copy = (value) => structuredClone(value)
const TASK_FIELDS = { title: 'Task', priority: 3, dueDate: null, completedAt: null, userId: 'local-user' }

function newTask(title, minutesAgo = 10) {
  const at = new Date(Date.now() - minutesAgo * 60_000).toISOString()
  return { ...TASK_FIELDS, id: crypto.randomUUID(), title, createdAt: at, updatedAt: at }
}

function plannerWith(...tasks) {
  const data = createEmptyData()
  data.profile.name = 'Priya'
  data.tasks = tasks
  return data
}

/** Put a planner on "this device" for the account. */
const onThisDevice = (data) => window.localStorage.setItem(`satsops:v1:${ACCOUNT}`, JSON.stringify(data))
const deviceTitles = () => readAccountDb(ACCOUNT).tasks.map((task) => task.title).sort()
const onlineTitles = () => online.row.data.tasks.map((task) => task.title).sort()

beforeEach(() => {
  rows.clear()
  cloud.fetchCloudPlanner.mockImplementation(async (id) => (rows.has(id) ? copy(rows.get(id)) : null))
  cloud.fetchCloudRevision.mockImplementation(async (id) => rows.get(id)?.revision ?? null)
  cloud.createCloudPlanner.mockImplementation(async (id, data) => {
    if (rows.has(id)) throw new cloud.PlannerConflictError()
    rows.set(id, { data: copy(data), revision: 1 })
    return 1
  })
  cloud.updateCloudPlanner.mockImplementation(async (id, data, revision) => {
    if (rows.get(id)?.revision !== revision) throw new cloud.PlannerConflictError()
    rows.set(id, { data: copy(data), revision: revision + 1 })
    return revision + 1
  })
  selectStorageAccount(ACCOUNT)
})

afterEach(() => {
  stopSync()
  vi.useRealTimers()
})

describe('first sync', () => {
  it('uploads this device’s planner when the account has no online copy yet', async () => {
    onThisDevice(plannerWith(newTask('Essay')))
    const status = await startSync(ACCOUNT)
    expect(status.state).toBe('synced')
    expect(onlineTitles()).toEqual(['Essay'])
    expect(cloud.createCloudPlanner).toHaveBeenCalledOnce()
  })

  it('brings the online copy to a device that has no planner, and tells the open page', async () => {
    online.row = { data: plannerWith(newTask('Finance exam prep')), revision: 4 }
    const onChange = vi.fn()
    const stop = watchPlannerChanges(onChange)

    await startSync(ACCOUNT)
    stop()

    expect(deviceTitles()).toEqual(['Finance exam prep'])
    expect(onChange).toHaveBeenCalledOnce()
    expect(cloud.updateCloudPlanner).not.toHaveBeenCalled() // nothing new to upload
  })

  it('combines what each browser had, everywhere', async () => {
    online.row = { data: plannerWith(newTask('Added in Chrome')), revision: 2 }
    onThisDevice(plannerWith(newTask('Added in Firefox')))

    await startSync(ACCOUNT)

    expect(deviceTitles()).toEqual(['Added in Chrome', 'Added in Firefox'])
    expect(onlineTitles()).toEqual(['Added in Chrome', 'Added in Firefox'])
    expect(online.row.revision).toBe(3)
  })

  it('does nothing while neither side has a planner (setup form still open)', async () => {
    expect((await startSync(ACCOUNT)).state).toBe('synced')
    expect(readAccountDb(ACCOUNT)).toBeNull()
    expect(online.row).toBeNull()
    expect(rows.size).toBe(0)
  })

  it('upgrades an older planner on this device before combining', async () => {
    const old = plannerWith(newTask('From before sync'))
    delete old.deletions
    delete old.resetAt
    onThisDevice({ ...old, schemaVersion: 3 })
    await startSync(ACCOUNT)
    expect(readAccountDb(ACCOUNT).schemaVersion).toBe(SCHEMA_VERSION)
    expect(online.row.data.deletions).toEqual({})
  })
})

describe('after a change', () => {
  it('uploads about 1.5 seconds later, not on every keystroke', async () => {
    vi.useFakeTimers()
    onThisDevice(plannerWith())
    await startSync(ACCOUNT)

    await insertItem('tasks', newTask('Call mentor'))
    await insertItem('tasks', newTask('Book room'))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(onlineTitles()).toEqual([])

    await vi.advanceTimersByTimeAsync(600)
    expect(onlineTitles()).toEqual(['Book room', 'Call mentor'])
    expect(cloud.updateCloudPlanner).toHaveBeenCalledOnce()
  })

  it('only checks the revision when nothing changed on either side', async () => {
    onThisDevice(plannerWith(newTask('Essay')))
    await startSync(ACCOUNT)
    expect(cloud.fetchCloudPlanner).toHaveBeenCalledOnce()

    window.dispatchEvent(new Event('online')) // a routine check
    await flushSync()
    expect(cloud.fetchCloudRevision).toHaveBeenCalledOnce()
    expect(cloud.fetchCloudPlanner).toHaveBeenCalledOnce() // no download

    const fromPhone = copy(online.row.data)
    fromPhone.tasks.push(newTask('From the phone'))
    online.row = { data: fromPhone, revision: online.row.revision + 1 }
    window.dispatchEvent(new Event('online'))
    await flushSync()
    expect(cloud.fetchCloudPlanner).toHaveBeenCalledTimes(2)
    expect(deviceTitles()).toEqual(['Essay', 'From the phone'])
  })

  it('sends waiting changes straight away when asked (before signing out)', async () => {
    vi.useFakeTimers()
    onThisDevice(plannerWith())
    await startSync(ACCOUNT)
    await insertItem('tasks', newTask('Last change'))
    await flushSync()
    expect(onlineTitles()).toEqual(['Last change'])
  })

  it('removes a deleted item on the other devices instead of bringing it back', async () => {
    const deck = newTask('Deck')
    online.row = { data: plannerWith(newTask('Essay'), deck), revision: 1 }
    await startSync(ACCOUNT)

    await removeWhere('tasks', (task) => task.id === deck.id)
    await syncNow()

    expect(onlineTitles()).toEqual(['Essay'])
    expect(Object.keys(online.row.data.deletions)).toEqual([`tasks:${deck.id}`])
  })

  it('combines and retries when another device saved at the same moment', async () => {
    const theirs = newTask('Theirs')
    onThisDevice(plannerWith(newTask('Mine')))
    online.row = { data: plannerWith(theirs), revision: 1 }
    // The other device saves between our download and our upload.
    cloud.fetchCloudPlanner.mockImplementationOnce(async () => {
      const seen = copy(online.row)
      online.row = { data: plannerWith(theirs, newTask('Theirs, later')), revision: 2 }
      return seen
    })

    expect((await startSync(ACCOUNT)).state).toBe('synced')
    expect(cloud.updateCloudPlanner).toHaveBeenCalledTimes(2)
    expect(onlineTitles()).toEqual(['Mine', 'Theirs', 'Theirs, later'])
    expect(deviceTitles()).toEqual(['Mine', 'Theirs', 'Theirs, later'])
  })

  it('after Clear everything on one device, the other drops what it had', async () => {
    // Laptop: clear everything and sync.
    onThisDevice(plannerWith(newTask('Old essay', 60)))
    await startSync(ACCOUNT)
    await clearAllData()
    await syncNow()
    expect(onlineTitles()).toEqual([])
    stopSync()

    // Phone: still has the old planner; it syncs next.
    onThisDevice(plannerWith(newTask('Old essay', 60), newTask('Old deck', 60)))
    await startSync(ACCOUNT)
    expect(deviceTitles()).toEqual([])
    expect(onlineTitles()).toEqual([])
  })
})

describe('when sync can’t run', () => {
  it('says so when the planners table isn’t set up, and starts syncing once it is, without a reload', async () => {
    onThisDevice(plannerWith(newTask('Essay')))
    cloud.fetchCloudPlanner.mockRejectedValueOnce(new cloud.SyncNotSetUpError())
    expect((await startSync(ACCOUNT)).state).toBe('not-set-up')
    expect(online.row).toBeNull()

    // The owner runs the SQL; the next change (or focus, or the minute check) syncs.
    await insertItem('tasks', newTask('More'))
    expect((await flushSync()).state).toBe('synced')
    expect(onlineTitles()).toEqual(['Essay', 'More'])
  })

  it('never overwrites an online copy saved by a newer version', async () => {
    onThisDevice(plannerWith(newTask('Essay')))
    online.row = { data: { ...plannerWith(), schemaVersion: SCHEMA_VERSION + 1 }, revision: 9 }

    const status = await startSync(ACCOUNT)
    expect(status.state).toBe('outdated')
    expect(cloud.updateCloudPlanner).not.toHaveBeenCalled()
    expect(deviceTitles()).toEqual(['Essay'])
  })

  it('waits offline and syncs when the device is back online', async () => {
    onThisDevice(plannerWith(newTask('Written offline')))
    cloud.fetchCloudPlanner.mockRejectedValueOnce(new Error('We couldn’t load your planner: TypeError: Failed to fetch'))

    expect((await startSync(ACCOUNT)).state).toBe('offline')
    window.dispatchEvent(new Event('online'))
    await flushSync()
    expect(getSyncStatus().state).toBe('synced')
    expect(onlineTitles()).toEqual(['Written offline'])
  })

  it('reports other failures with their reason', async () => {
    onThisDevice(plannerWith())
    cloud.fetchCloudPlanner.mockRejectedValueOnce(new Error('We couldn’t load your planner: JWT expired'))
    expect(await startSync(ACCOUNT)).toMatchObject({ state: 'error', message: 'We couldn’t load your planner: JWT expired' })
  })

  it('writes nothing after it is stopped (signed out mid-sync)', async () => {
    online.row = { data: plannerWith(newTask('Theirs')), revision: 1 }
    let release
    cloud.fetchCloudPlanner.mockImplementationOnce(() => new Promise((resolve) => (release = () => resolve(copy(online.row)))))

    const first = startSync(ACCOUNT)
    await vi.waitFor(() => expect(release).toBeTypeOf('function')) // the download is in flight
    stopSync()
    release()
    await first

    expect(readAccountDb(ACCOUNT)).toBeNull()
    expect(getSyncStatus().state).toBe('off')
  })

  it('switching accounts syncs only the new account', async () => {
    writeAccountDb('acc-other', plannerWith(newTask('Other person’s task')))
    onThisDevice(plannerWith(newTask('Priya’s task')))
    await startSync('acc-other')
    await startSync(ACCOUNT)
    expect(onlineTitles()).toEqual(['Priya’s task'])
    expect(rows.get('acc-other').data.tasks.map((task) => task.title)).toEqual(['Other person’s task'])
    expect(cloud.createCloudPlanner.mock.calls.map(([id]) => id)).toEqual(['acc-other', ACCOUNT])
  })
})

/** Each device's own copy of the planner (the same account online), for switching between them. */
const deviceCopies = new Map()
let device = null

/** Open the app on another device: its own copy of the planner, the same account online. */
function openOn(name) {
  const key = `satsops:v1:${ACCOUNT}`
  stopSync()
  if (device) deviceCopies.set(device, window.localStorage.getItem(key))
  const saved = deviceCopies.get(name)
  if (saved) window.localStorage.setItem(key, saved)
  else window.localStorage.removeItem(key)
  device = name
  return startSync(ACCOUNT)
}

async function startOnLaptop() {
  deviceCopies.clear()
  device = null
  await openOn('laptop')
}

describe('Cart Compass on every device (same account)', () => {
  const shopping = () => readAccountDb(ACCOUNT).shoppingItems
  const names = (items) => items.map((item) => item.title).sort()
  const SHOES = { title: 'Formal shoes', price: 3499, quantity: 1, priority: 'high', needBy: '2026-12-16', note: 'Black, size 9' }
  const CHARGER = { title: 'Laptop charger', price: 2199, quantity: 1, priority: 'high', needBy: null, note: '' }

  beforeEach(startOnLaptop)

  it('an item added on the laptop shows on the phone exactly as entered', async () => {
    onThisDevice(plannerWith())
    await syncNow()
    const shoes = await createShoppingItem(SHOES)
    await syncNow()

    expect((await openOn('phone')).state).toBe('synced')
    expect(shopping()).toEqual([shoes])
  })

  it('ticking an item bought on the phone shows it as bought, with its date, on the laptop', async () => {
    onThisDevice(plannerWith())
    const shoes = await createShoppingItem(SHOES)
    await syncNow()

    await openOn('phone')
    await setShoppingItemBought(shoes.id, '2026-12-11')
    await syncNow()

    await openOn('laptop')
    expect(shopping()).toMatchObject([{ id: shoes.id, boughtOn: '2026-12-11' }])
  })

  it('an item deleted on one device is removed on the other and doesn’t come back', async () => {
    onThisDevice(plannerWith())
    const shoes = await createShoppingItem(SHOES)
    await createShoppingItem(CHARGER)
    await syncNow()
    await openOn('phone') // the phone now has both

    await openOn('laptop')
    await deleteShoppingItem(shoes.id)
    await syncNow()

    expect(names((await openOn('phone'), shopping()))).toEqual(['Laptop charger'])
    expect(names(online.row.data.shoppingItems)).toEqual(['Laptop charger'])
  })

  it('combines items added and edited on both devices while they were apart', async () => {
    onThisDevice(plannerWith())
    const shoes = await createShoppingItem(SHOES)
    await syncNow()
    await openOn('phone')
    stopSync() // the phone goes offline …
    await updateShoppingItem(shoes.id, { price: 2999 })
    await createShoppingItem({ ...CHARGER, title: 'Desk plant', priority: 'low', price: 349 })

    await openOn('laptop') // … while the laptop adds something too
    await createShoppingItem(CHARGER)
    await syncNow()

    await openOn('phone') // back online
    expect(names(shopping())).toEqual(['Desk plant', 'Formal shoes', 'Laptop charger'])
    expect(shopping().find((item) => item.id === shoes.id).price).toBe(2999)

    await openOn('laptop')
    expect(names(shopping())).toEqual(['Desk plant', 'Formal shoes', 'Laptop charger'])
    expect(shopping().find((item) => item.id === shoes.id).price).toBe(2999)
  })

  it('the currency chosen on one device is used on the others', async () => {
    onThisDevice(plannerWith())
    await syncNow()
    await openOn('phone')

    await openOn('laptop')
    await updateProfile({ currency: 'USD' })
    await syncNow()

    await openOn('phone')
    expect(readAccountDb(ACCOUNT).profile.currency).toBe('USD')
  })

  it('a planner saved before Cart Compass existed still gets the account’s items', async () => {
    onThisDevice(plannerWith())
    await createShoppingItem(SHOES)
    await syncNow()

    const older = plannerWith(newTask('Essay'))
    delete older.shoppingItems
    deviceCopies.set('old phone', JSON.stringify(older))
    await openOn('old phone')

    expect(names(shopping())).toEqual(['Formal shoes'])
    expect(deviceTitles()).toEqual(['Essay'])
    expect(names(online.row.data.shoppingItems)).toEqual(['Formal shoes'])
    expect(onlineTitles()).toEqual(['Essay'])
  })
})

describe('repeating tasks on every device (same account)', () => {
  beforeEach(startOnLaptop)

  const WEEKLY = { ...TASK_FIELDS, title: 'Weekly report', dueDate: '2026-12-04', repeat: { every: 'week', daysOfWeek: [5] } }
  const report = () => readAccountDb(ACCOUNT).tasks.find((task) => task.title === 'Weekly report')

  it('a repeating task, and each day ticked, reach the other device', async () => {
    onThisDevice(plannerWith())
    const task = await createTask(WEEKLY)
    await setOccurrenceCompleted(task.id, '2026-12-04', true)
    await syncNow()

    await openOn('phone')
    expect(report()).toMatchObject({ repeat: { every: 'week', daysOfWeek: [5] }, dueDate: '2026-12-04', status: 'todo' })
    expect(Object.keys(report().completions)).toEqual(['2026-12-04'])
    await setOccurrenceCompleted(task.id, '2026-12-11', true)
    await setOccurrenceCompleted(task.id, '2026-12-04', false)
    await syncNow()

    await openOn('laptop')
    expect(Object.keys(report().completions)).toEqual(['2026-12-11'])
    expect(readAccountDb(ACCOUNT).tasks).toHaveLength(1) // one task, not a copy per week
  })
})
