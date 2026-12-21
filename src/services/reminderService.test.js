import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyData } from '../data/seed.js'
import * as authService from './authService.js'
import * as pushService from './pushService.js'
import {
  fetchPushPublicKey,
  forgetThisDevice,
  markRemindersOff,
  refreshReminders,
  RemindersNotSetUpError,
  startReminders,
  stopReminders,
} from './reminderService.js'
import { readAccountDb, selectStorageAccount, writeAccountDb } from './storage.js'

vi.mock('./authService.js', () => ({ getSupabase: vi.fn() }))
vi.mock('./pushService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getDeviceSubscription: vi.fn(async () => null),
  unsubscribeDevice: vi.fn(async () => null),
}))

const ACCOUNT = 'acc-1'

/** A fake Supabase client: `answers[name]` gives each function's `{ data, error }`. */
let calls
let answers
function fakeSupabase() {
  return {
    rpc: (name, args) => ({
      abortSignal: async () => {
        calls.push({ name, args })
        const answer = answers[name] ?? { data: null, error: null }
        return typeof answer === 'function' ? answer(args) : answer
      },
    }),
  }
}

const uploads = () => calls.filter((call) => call.name === 'set_my_reminders')
const talk = (overrides) => ({
  id: 'e1',
  title: 'Pre-Placement Talk',
  type: 'event',
  date: '2026-12-11',
  startTime: '10:45',
  endTime: '11:45',
  location: 'Room 312',
  ...overrides,
})

function givePlanner({ reminders, events = [talk()] } = {}) {
  const db = createEmptyData()
  db.profile.reminders = reminders
  db.events = events
  writeAccountDb(ACCOUNT, db)
  return db
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date(2026, 11, 11, 9, 0))
  calls = []
  answers = { set_my_reminders: { data: 1, error: null } }
  authService.getSupabase.mockResolvedValue(fakeSupabase())
  pushService.getDeviceSubscription.mockResolvedValue(null)
  selectStorageAccount(ACCOUNT)
})

afterEach(() => {
  stopReminders()
  vi.useRealTimers()
})

describe('keeping the online list in step with the planner', () => {
  it('sends nothing while the account has reminders off', async () => {
    givePlanner({ reminders: { isOn: false } })
    startReminders(ACCOUNT)
    givePlanner({ reminders: undefined })
    await vi.advanceTimersByTimeAsync(10_000)
    expect(uploads()).toEqual([])
  })

  it('sends the list a few seconds after starting and after each change, but not when nothing changed', async () => {
    givePlanner({ reminders: { isOn: true } })
    startReminders(ACCOUNT)
    await vi.advanceTimersByTimeAsync(2_900)
    expect(uploads()).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(200)
    expect(uploads()).toHaveLength(1)
    expect(uploads()[0].args.p_items).toEqual([
      expect.objectContaining({ key: 'event:e1@2026-12-11', title: 'Pre-Placement Talk', url: 'schedule?view=day&date=2026-12-11' }),
    ])

    // A write that doesn't change any reminder (say, ticking a task) sends nothing.
    givePlanner({ reminders: { isOn: true } })
    await vi.advanceTimersByTimeAsync(5_000)
    expect(uploads()).toHaveLength(1)

    givePlanner({ reminders: { isOn: true, leadMinutes: 60 }, events: [talk(), talk({ id: 'e2', date: '2026-12-14' })] })
    await vi.advanceTimersByTimeAsync(3_000)
    expect(uploads()).toHaveLength(2)
    expect(uploads()[1].args.p_items.map((item) => item.key)).toEqual(['event:e1@2026-12-11', 'event:e2@2026-12-14'])
  })

  it('tries again a minute later when the list couldn’t be sent', async () => {
    answers.set_my_reminders = { data: null, error: { code: 'XX000', message: 'offline' } }
    givePlanner({ reminders: { isOn: true } })
    startReminders(ACCOUNT)
    await vi.advanceTimersByTimeAsync(3_000)
    expect(uploads()).toHaveLength(1)
    answers.set_my_reminders = { data: 1, error: null }
    await vi.advanceTimersByTimeAsync(60_000)
    expect(uploads()).toHaveLength(2)
  })

  it('checks every hour, so events that have started leave the list', async () => {
    givePlanner({ reminders: { isOn: true }, events: [talk(), talk({ id: 'e2', date: '2026-12-12' })] })
    startReminders(ACCOUNT)
    await vi.advanceTimersByTimeAsync(3_000)
    expect(uploads()[0].args.p_items).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(2 * 60 * 60_000) // 11:00: the 10:45 talk has started
    expect(uploads().at(-1).args.p_items.map((item) => item.key)).toEqual(['event:e2@2026-12-12'])
  })

  it('sends right away on request, and stops when told to', async () => {
    givePlanner({ reminders: { isOn: true } })
    startReminders(ACCOUNT)
    await vi.advanceTimersByTimeAsync(3_000)
    refreshReminders()
    await vi.advanceTimersByTimeAsync(0)
    expect(uploads()).toHaveLength(2)

    stopReminders()
    givePlanner({ reminders: { isOn: true }, events: [] })
    await vi.advanceTimersByTimeAsync(60 * 60_000)
    expect(uploads()).toHaveLength(2)
  })

  it('keeps the account’s copy of this device’s subscription current', async () => {
    pushService.getDeviceSubscription.mockResolvedValue({
      endpoint: 'https://push.example/1',
      toJSON: () => ({ endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } }),
    })
    givePlanner({ reminders: { isOn: true } })
    startReminders(ACCOUNT)
    await vi.advanceTimersByTimeAsync(0)
    expect(calls).toContainEqual({
      name: 'save_push_subscription',
      args: { p_endpoint: 'https://push.example/1', p_p256dh: 'p', p_auth: 'a' },
    })
  })
})

describe('fetchPushPublicKey', () => {
  it('gives the key once the setup is done', async () => {
    answers.push_public_key = { data: 'BPublicKey', error: null }
    await expect(fetchPushPublicKey()).resolves.toBe('BPublicKey')
  })

  it('says reminders aren’t set up when the functions are missing or the key isn’t made yet', async () => {
    answers.push_public_key = { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }
    await expect(fetchPushPublicKey()).rejects.toBeInstanceOf(RemindersNotSetUpError)
    answers.push_public_key = { data: null, error: null }
    await expect(fetchPushPublicKey()).rejects.toBeInstanceOf(RemindersNotSetUpError)
  })

  it('reports other failures as they are', async () => {
    answers.push_public_key = { data: null, error: { code: 'XX000', message: 'Network down' } }
    await expect(fetchPushPublicKey()).rejects.toThrow('We couldn’t reach SatsOps reminders: Network down')
  })
})

describe('forgetThisDevice and markRemindersOff', () => {
  it('tells the account first, then the browser, and says how many devices are left', async () => {
    pushService.getDeviceSubscription.mockResolvedValue({ endpoint: 'https://push.example/1' })
    answers.forget_push_subscription = { data: 2, error: null }
    await expect(forgetThisDevice()).resolves.toBe(2)
    expect(calls).toEqual([{ name: 'forget_push_subscription', args: { p_endpoint: 'https://push.example/1' } }])
    expect(pushService.unsubscribeDevice).toHaveBeenCalled()
  })

  it('keeps the subscription when the account couldn’t be told', async () => {
    pushService.getDeviceSubscription.mockResolvedValue({ endpoint: 'https://push.example/1' })
    answers.forget_push_subscription = { data: null, error: { code: 'XX000', message: 'offline' } }
    await expect(forgetThisDevice()).rejects.toThrow('offline')
    expect(pushService.unsubscribeDevice).not.toHaveBeenCalled()
  })

  it('does nothing on a device without reminders', async () => {
    await expect(forgetThisDevice()).resolves.toBeNull()
    expect(calls).toEqual([])
  })

  it('switches the account’s reminders off in its planner, keeping its choices', async () => {
    givePlanner({ reminders: { isOn: true, leadMinutes: 15, includeClasses: true } })
    await markRemindersOff(ACCOUNT)
    expect(readAccountDb(ACCOUNT).profile.reminders).toEqual({ isOn: false, leadMinutes: 15, includeClasses: true })
  })
})
