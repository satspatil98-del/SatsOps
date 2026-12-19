import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createSeedData } from '../../data/seed.js'
import * as accountService from '../../services/accountService.js'
import * as authService from '../../services/authService.js'
import * as cloud from '../../services/cloudPlannerService.js'
import { LAST_ACCOUNT_KEY, storageKeyFor, STORAGE_KEY } from '../../services/storage.js'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'

pinToday()

// A Supabase project is "configured", but no request leaves the test.
vi.mock('../../services/authService.js', () => ({
  isAccountsEnabled: () => true,
  restoreSession: vi.fn(),
  watchAccount: vi.fn(async () => () => {}),
  signInWithGoogle: vi.fn(async () => {}),
  signOut: vi.fn(async () => {}),
  getSupabase: vi.fn(),
}))

vi.mock('../../services/accountService.js', () => ({
  fetchAccountProfile: vi.fn(async () => null),
  saveAccountProfile: vi.fn(async () => {}),
  recordVisit: vi.fn(async () => {}),
  sendFeedback: vi.fn(async () => {}),
  deleteAccount: vi.fn(async () => {}),
}))

// Each account's online planner lives in memory here (see syncService.test.js for the sync rules).
vi.mock('../../services/cloudPlannerService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchCloudPlanner: vi.fn(),
  fetchCloudRevision: vi.fn(),
  createCloudPlanner: vi.fn(),
  updateCloudPlanner: vi.fn(),
}))
const onlinePlanners = new Map()
const onlinePlanner = (accountId = 'acc-priya') => onlinePlanners.get(accountId)?.data ?? null

const PRIYA = { id: 'acc-priya', email: 'priya@example.com', name: 'Priya Sharma', avatarUrl: null }

/** What Priya saved when she set up on another device. */
const PRIYA_PROFILE = {
  name: 'Priya S',
  occupationType: 'freelancer',
  occupationLabel: 'Designer',
  dayStart: '08:00',
  dayEnd: '22:30',
}

const signedInAs = (account) => authService.restoreSession.mockResolvedValue({ account, error: null })
const storedPlanner = (accountId) => JSON.parse(window.localStorage.getItem(storageKeyFor(accountId)))

/** Give Priya a planner on this device, so the app opens straight away. */
function givePlanner(account = PRIYA) {
  const data = createSeedData()
  data.profile.name = account.name
  window.localStorage.setItem(storageKeyFor(account.id), JSON.stringify(data))
}

beforeEach(() => {
  vi.clearAllMocks()
  authService.watchAccount.mockImplementation(async () => () => {})
  accountService.fetchAccountProfile.mockResolvedValue(null)

  onlinePlanners.clear()
  cloud.fetchCloudPlanner.mockImplementation(async (id) => (onlinePlanners.has(id) ? structuredClone(onlinePlanners.get(id)) : null))
  cloud.fetchCloudRevision.mockImplementation(async (id) => onlinePlanners.get(id)?.revision ?? null)
  cloud.createCloudPlanner.mockImplementation(async (id, data) => {
    if (onlinePlanners.has(id)) throw new cloud.PlannerConflictError()
    onlinePlanners.set(id, { data: structuredClone(data), revision: 1 })
    return 1
  })
  cloud.updateCloudPlanner.mockImplementation(async (id, data, revision) => {
    if (onlinePlanners.get(id)?.revision !== revision) throw new cloud.PlannerConflictError()
    onlinePlanners.set(id, { data: structuredClone(data), revision: revision + 1 })
    return revision + 1
  })
})

describe('signing in', () => {
  it('asks signed-out visitors to continue with Google', async () => {
    authService.restoreSession.mockResolvedValue({ account: null, error: null })
    renderApp('/')

    expect(await screen.findByRole('heading', { level: 1, name: /Plan your week/ })).toBeTruthy()
    expect(screen.getByText(/We use your Google name, email and photo/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Privacy policy' }).getAttribute('href')).toBe('/privacy.html')
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }))
    // No forced account list: Google decides, and skips it when one account is signed in there.
    expect(authService.signInWithGoogle).toHaveBeenCalledExactlyOnceWith({ loginHint: undefined, chooseAccount: false })
    expect(await screen.findByRole('button', { name: 'Opening Google…' })).toHaveProperty('disabled', true)
  })

  it('offers to continue as the person who last signed in on this device', async () => {
    window.localStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify({ email: 'priya@example.com', name: 'Priya Sharma' }))
    authService.restoreSession.mockResolvedValue({ account: null, error: null })
    renderApp('/')

    const button = await screen.findByRole('button', { name: /^Continue as Priya/ })
    expect(button.textContent).toContain('priya@example.com')
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull()

    fireEvent.click(button)
    expect(authService.signInWithGoogle).toHaveBeenCalledExactlyOnceWith({
      loginHint: 'priya@example.com',
      chooseAccount: false,
    })
  })

  it('can switch to another Google account', async () => {
    window.localStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify({ email: 'priya@example.com', name: 'Priya Sharma' }))
    authService.restoreSession.mockResolvedValue({ account: null, error: null })
    renderApp('/')

    fireEvent.click(await screen.findByRole('button', { name: 'Use another Google account' }))
    expect(authService.signInWithGoogle).toHaveBeenCalledExactlyOnceWith({ loginHint: undefined, chooseAccount: true })
  })

  it('explains a failed or cancelled sign-in', async () => {
    authService.restoreSession.mockResolvedValue({ account: null, error: 'Sign-in was cancelled. Try again when you’re ready.' })
    renderApp('/')
    expect((await screen.findByRole('alert')).textContent).toMatch(/cancelled/)
  })

  it('lets the person try again when Google can’t be opened', async () => {
    authService.restoreSession.mockResolvedValue({ account: null, error: null })
    authService.signInWithGoogle.mockRejectedValueOnce(new Error('We couldn’t reach the sign-in service.'))
    renderApp('/')

    fireEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/couldn’t reach/)
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toHaveProperty('disabled', false)
  })

  it('opens the app for someone with a planner on this device', async () => {
    signedInAs(PRIYA)
    givePlanner()
    renderApp('/')

    expect(await screen.findByRole('heading', { level: 1, name: /Good morning, Priya/ })).toBeTruthy()
    expect(accountService.recordVisit).toHaveBeenCalledWith('acc-priya')
    expect(accountService.fetchAccountProfile).not.toHaveBeenCalled()
    expect(JSON.parse(window.localStorage.getItem(LAST_ACCOUNT_KEY))).toEqual({
      email: 'priya@example.com',
      name: 'Priya Sharma',
    })
  })
})

describe('returning on another device or browser', () => {
  it('opens the planner straight away from the saved profile, without the setup form', async () => {
    signedInAs(PRIYA)
    accountService.fetchAccountProfile.mockResolvedValue(PRIYA_PROFILE)
    renderApp('/')

    expect(await screen.findByRole('heading', { level: 1, name: /Good morning, Priya/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Create my planner' })).toBeNull()
    expect(await screen.findByText('Welcome back, Priya')).toBeTruthy()
    expect(screen.getByText(/Plans from your other devices appear once they open SatsOps again/)).toBeTruthy()
    expect(accountService.fetchAccountProfile).toHaveBeenCalledWith('acc-priya')
    expect(accountService.saveAccountProfile).not.toHaveBeenCalled()

    const planner = storedPlanner('acc-priya')
    expect(planner.tasks).toEqual([])
    expect(planner.profile).toMatchObject({
      name: 'Priya S',
      occupationType: 'freelancer',
      occupationLabel: 'Designer',
      dayStart: '08:00',
      dayEnd: '22:30',
    })
  })

  it('starts empty at level 1, even for someone whose first device began with the sample week', async () => {
    signedInAs(PRIYA)
    accountService.fetchAccountProfile.mockResolvedValue({ ...PRIYA_PROFILE, startMode: 'sample' })
    renderApp('/')

    expect(await screen.findByText('Welcome back, Priya')).toBeTruthy()
    expect((await screen.findAllByLabelText(/: Level 1 .*XP to next level/)).length).toBeGreaterThan(0)
    const planner = storedPlanner('acc-priya')
    expect(planner.tasks).toEqual([])
    expect(planner.xpEvents).toEqual([])
  })

  it('says plans stay on other devices when online sync isn’t set up', async () => {
    signedInAs(PRIYA)
    cloud.fetchCloudPlanner.mockRejectedValue(new cloud.SyncNotSetUpError())
    accountService.fetchAccountProfile.mockResolvedValue(PRIYA_PROFILE)
    renderApp('/')

    expect(await screen.findByText('We used your saved details. Plans on your other devices stay there for now.')).toBeTruthy()
  })

  it('leaves the older planner in this browser out of the account', async () => {
    signedInAs(PRIYA)
    accountService.fetchAccountProfile.mockResolvedValue(PRIYA_PROFILE)
    const old = createSeedData()
    old.tasks[0].title = 'Task from the sample week'
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(old))
    renderApp('/tasks')

    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeTruthy()
    expect(screen.queryByText('Task from the sample week')).toBeNull()
    expect(storedPlanner('acc-priya').tasks).toEqual([])
    expect(storedPlanner('acc-priya').xpEvents).toEqual([])
  })

  it('shows the form, pre-filled, when the planner can’t be saved on this device', async () => {
    signedInAs(PRIYA)
    accountService.fetchAccountProfile.mockResolvedValue(PRIYA_PROFILE)
    const setItem = Storage.prototype.setItem
    const blockAccountKey = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (key, value) {
      if (key === storageKeyFor('acc-priya')) throw new Error('The storage is full')
      return setItem.call(this, key, value)
    })
    onTestFinished(() => blockAccountKey.mockRestore())
    renderApp('/')

    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back, Priya' })).toBeTruthy()
    expect(screen.getByLabelText('Your name').value).toBe('Priya S')
    expect(screen.getByRole('radio', { name: 'Freelancer' }).checked).toBe(true)
    expect(screen.getByLabelText('Ends at').value).toBe('22:30')
    expect(window.localStorage.getItem(storageKeyFor('acc-priya'))).toBeNull()
  })

  it('falls back to the setup form when the saved profile can’t be loaded', async () => {
    signedInAs(PRIYA)
    accountService.fetchAccountProfile.mockRejectedValue(new Error('We couldn’t load your profile: offline'))
    renderApp('/')

    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Priya' })).toBeTruthy()
    expect(screen.getByLabelText('Your name').value).toBe('Priya Sharma')
  })
})

describe('sync between devices', () => {
  const newer = () => new Date(Date.now() + 1000).toISOString()

  /** Save a new version of Priya's online planner, as another device would. */
  function saveOnline(data) {
    const revision = onlinePlanners.get('acc-priya')?.revision ?? 0
    onlinePlanners.set('acc-priya', { data, revision: revision + 1 })
  }

  it('opens a new browser with the planner from the account, without the setup form', async () => {
    signedInAs(PRIYA)
    const data = createSeedData()
    data.profile.name = 'Priya S'
    data.tasks[0].title = 'Revise for the finance exam'
    saveOnline(data)
    renderApp('/tasks')

    expect(await screen.findByText('Revise for the finance exam')).toBeTruthy()
    expect(screen.getByText('Welcome back, Priya')).toBeTruthy()
    expect(screen.getByText(/Your planner is here from your account/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Create my planner' })).toBeNull()
    expect(accountService.fetchAccountProfile).not.toHaveBeenCalled()
    expect(storedPlanner('acc-priya').profile.name).toBe('Priya S')
  })

  it('shows what was added on another device, and keeps the newer edit from this browser', async () => {
    signedInAs(PRIYA)
    const here = createSeedData()
    here.tasks[0] = { ...here.tasks[0], title: 'Edited in this browser', updatedAt: new Date().toISOString() }
    window.localStorage.setItem(storageKeyFor('acc-priya'), JSON.stringify(here))
    const other = structuredClone(here)
    other.tasks[0] = { ...other.tasks[0], title: 'Older title', updatedAt: '2026-12-01T09:00:00.000Z' }
    other.tasks.push({ ...here.tasks[0], id: 'from-phone', title: 'Added on my phone', updatedAt: newer() })
    saveOnline(other)
    renderApp('/tasks')

    expect(await screen.findByText('Added on my phone')).toBeTruthy()
    expect(screen.getByText('Edited in this browser')).toBeTruthy()
    expect(screen.queryByText('Older title')).toBeNull()
    await waitFor(() => expect(onlinePlanner().tasks.map((task) => task.title)).toContain('Edited in this browser'))
  })

  it('picks up a change from another device when the page gets focus again', async () => {
    signedInAs(PRIYA)
    givePlanner()
    renderApp('/tasks')
    await screen.findByRole('heading', { level: 1, name: 'Tasks' })
    await waitFor(() => expect(onlinePlanner()).not.toBeNull())

    // Meanwhile, on the phone:
    const fromPhone = onlinePlanner()
    fromPhone.tasks.push({ ...fromPhone.tasks[0], id: 'phone-task', title: 'Book the seminar room', updatedAt: newer() })
    saveOnline(fromPhone)

    vi.setSystemTime(new Date(Date.now() + 30_000))
    act(() => window.dispatchEvent(new Event('focus')))
    expect(await screen.findByText('Book the seminar room')).toBeTruthy()
  })

  it('shows the sync state in Settings, and Sync now brings in changes', async () => {
    signedInAs(PRIYA)
    givePlanner()
    renderApp('/settings')

    expect(await screen.findByText('Synced just now')).toBeTruthy()
    expect(screen.getByText(/the same on every device you sign in on/)).toBeTruthy()

    const fromLaptop = onlinePlanner()
    fromLaptop.profile = { ...fromLaptop.profile, name: 'Priya from the laptop', updatedAt: newer() }
    saveOnline(fromLaptop)
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))

    expect((await screen.findAllByText('Priya from the laptop')).length).toBeGreaterThan(0)
  })

  it('says sync isn’t switched on when the table is missing, and Sync now tries again', async () => {
    signedInAs(PRIYA)
    givePlanner()
    cloud.fetchCloudPlanner.mockRejectedValueOnce(new cloud.SyncNotSetUpError())
    renderApp('/settings')

    expect(await screen.findByText('Not switched on')).toBeTruthy()
    expect(screen.getByText(/saved in this browser only/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    expect(await screen.findByText('Synced just now')).toBeTruthy()
    expect(onlinePlanner()).not.toBeNull()
  })

  it('clears the planner in the account too, after confirmation', async () => {
    signedInAs(PRIYA)
    givePlanner()
    renderApp('/settings')
    await screen.findByText('Synced just now')
    expect(onlinePlanner().tasks.length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Clear…' }))
    expect(screen.getByText(/on every device you sign in on and in your account/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear everything' }))

    await waitFor(() => expect(onlinePlanner().tasks).toEqual([]), { timeout: 4000 })
    expect(onlinePlanner().resetAt).not.toBeNull()
  })

  it('sends the last change before signing out', async () => {
    signedInAs(PRIYA)
    givePlanner()
    renderApp('/settings')
    await screen.findByText('Synced just now')

    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    fireEvent.click(within(screen.getByRole('region', { name: 'Account' })).getByRole('button', { name: 'Sign out' }))

    expect(await screen.findByText('Signed out')).toBeTruthy()
    expect(onlinePlanner().profile.theme).toBe('dark')
  })
})

describe('first sign-in on this device', () => {
  it('sets up an empty planner at level 1 from the person’s answers', async () => {
    signedInAs(PRIYA)
    renderApp('/')

    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Priya' })).toBeTruthy()
    expect(screen.getByLabelText('Your name').value).toBe('Priya Sharma')
    // No way to start with sample data: every account begins empty.
    expect(screen.queryByRole('group', { name: /How would you like to start/ })).toBeNull()
    expect(screen.queryByRole('radio', { name: /sample/i })).toBeNull()
    expect(screen.getByText(/You start with an empty planner at level 1/)).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: 'Working professional' }))
    fireEvent.change(screen.getByLabelText(/Course or role/), { target: { value: 'Product analyst' } })
    fireEvent.change(screen.getByLabelText('Starts at'), { target: { value: '06:30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create my planner' }))

    expect(await screen.findByRole('heading', { level: 1, name: /Good morning, Priya/ })).toBeTruthy()
    expect(accountService.saveAccountProfile).toHaveBeenCalledWith(
      PRIYA,
      expect.objectContaining({
        name: 'Priya Sharma',
        occupationType: 'professional',
        occupationLabel: 'Product analyst',
        dayStart: '06:30',
        dayEnd: '23:00',
        start: 'fresh',
      }),
    )
    expect(screen.getByText('Nothing planned today')).toBeTruthy()
    expect(screen.getAllByLabelText(/: Level 1 .*XP to next level/).length).toBeGreaterThan(0)
    // No Habits card until the Habit Tracker is built.
    expect(screen.queryByRole('region', { name: 'Habits' })).toBeNull()

    const planner = storedPlanner('acc-priya')
    expect(planner.tasks).toEqual([])
    expect(planner.xpEvents).toEqual([])
    expect(planner.profile).toMatchObject({ name: 'Priya Sharma', occupationType: 'professional', dayStart: '06:30' })
  })

  it('starts empty even when this browser still has the sample week from before accounts', async () => {
    signedInAs(PRIYA)
    const old = createSeedData()
    old.tasks[0].title = 'Task from the sample week'
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(old))
    renderApp('/tasks')

    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Priya' })).toBeTruthy()
    expect(screen.queryByRole('radio', { name: /Keep what’s on this device/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Create my planner' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeTruthy()
    expect(screen.queryByText('Task from the sample week')).toBeNull()
    const planner = storedPlanner('acc-priya')
    expect(planner.tasks).toEqual([])
    expect(planner.xpEvents).toEqual([])
    expect(planner.profile.name).toBe('Priya Sharma')
  })

  it('keeps the form and explains when the profile can’t be saved', async () => {
    signedInAs(PRIYA)
    accountService.saveAccountProfile.mockRejectedValueOnce(new Error('We couldn’t save your profile: offline'))
    renderApp('/')

    fireEvent.click(await screen.findByRole('button', { name: 'Create my planner' }))

    expect((await screen.findByRole('alert')).textContent).toBe('We couldn’t save your profile: offline')
    expect(screen.getByRole('button', { name: 'Create my planner' })).toHaveProperty('disabled', false)
    expect(window.localStorage.getItem(storageKeyFor('acc-priya'))).toBeNull()
  })

  it('can sign out from the setup screen', async () => {
    signedInAs(PRIYA)
    renderApp('/')

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('button', { name: /^Continue as Priya/ })).toBeTruthy()
    expect(authService.signOut).toHaveBeenCalledTimes(1)
  })
})

describe('account in Settings', () => {
  const accountCard = () => screen.getByRole('region', { name: 'Account' })

  it('shows who is signed in and signs out, keeping the planner on this device', async () => {
    signedInAs(PRIYA)
    givePlanner()
    renderApp('/settings')

    expect(within(await screen.findByRole('region', { name: 'Account' })).getByText('priya@example.com')).toBeTruthy()
    fireEvent.click(within(accountCard()).getByRole('button', { name: 'Sign out' }))

    // Signing back in is one tap: the sign-in screen remembers who was here.
    expect(await screen.findByRole('button', { name: /^Continue as Priya/ })).toBeTruthy()
    expect(await screen.findByText('Signed out')).toBeTruthy()
    expect(storedPlanner('acc-priya')).not.toBeNull()
  })

  it('clears everything after confirmation, keeping the profile', async () => {
    signedInAs(PRIYA)
    givePlanner()
    renderApp('/settings')

    fireEvent.click(await screen.findByRole('button', { name: 'Clear…' }))
    expect(screen.getByText(/removes every class, exam, task, habit, goal and all XP/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear everything' }))

    expect(await screen.findByText('Your planner is empty')).toBeTruthy()
    expect(storedPlanner('acc-priya').tasks).toEqual([])
    expect(storedPlanner('acc-priya').profile.name).toBe('Priya Sharma')
  })
})

describe('deleting the account', () => {
  const accountCard = () => screen.getByRole('region', { name: 'Account' })

  it('asks first, then deletes it and forgets it on this device, without sending anything back', async () => {
    signedInAs(PRIYA)
    givePlanner()
    renderApp('/settings')
    await screen.findByText('Synced just now')
    expect(onlinePlanner()).not.toBeNull()
    // Supabase deletes the login, and with it the online planner.
    accountService.deleteAccount.mockImplementation(async () => onlinePlanners.delete('acc-priya'))

    fireEvent.click(within(accountCard()).getByRole('button', { name: 'Delete account…' }))
    const confirm = screen.getByRole('dialog', { name: 'Delete your account?' })
    expect(within(confirm).getByText(/permanently deletes the SatsOps account for priya@example.com/)).toBeTruthy()
    expect(accountService.deleteAccount).not.toHaveBeenCalled()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete my account' }))

    expect(await screen.findByText('Account deleted')).toBeTruthy()
    expect(accountService.deleteAccount).toHaveBeenCalledOnce()
    expect(authService.signOut).toHaveBeenCalledOnce()
    // Back to the sign-in screen, with no "Continue as Priya" and no planner left here.
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Continue as/ })).toBeNull()
    expect(storedPlanner('acc-priya')).toBeNull()
    expect(window.localStorage.getItem(LAST_ACCOUNT_KEY)).toBeNull()
    // Sync stopped first: the online planner isn't brought back.
    await new Promise((resolve) => setTimeout(resolve, 1800))
    expect(onlinePlanner()).toBeNull()
  })

  it('keeps everything, says why, and goes on syncing when it can’t be deleted', async () => {
    signedInAs(PRIYA)
    givePlanner()
    accountService.deleteAccount.mockRejectedValue(
      new Error('We couldn’t delete your account: deleting accounts isn’t switched on yet. Please ask through Send feedback.'),
    )
    renderApp('/settings')
    await screen.findByText('Synced just now')

    fireEvent.click(within(accountCard()).getByRole('button', { name: 'Delete account…' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete your account?' })).getByRole('button', { name: 'Delete my account' }))

    expect(await screen.findByText('Your account wasn’t deleted')).toBeTruthy()
    expect(screen.getByText(/deleting accounts isn’t switched on yet/)).toBeTruthy()
    expect(within(accountCard()).getByText('priya@example.com')).toBeTruthy()
    expect(authService.signOut).not.toHaveBeenCalled()
    expect(storedPlanner('acc-priya')).not.toBeNull()

    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    await waitFor(() => expect(onlinePlanner().profile.theme).toBe('dark'), { timeout: 4000 })
  })
})

describe('feedback', () => {
  async function openFeedback() {
    signedInAs(PRIYA)
    givePlanner()
    renderApp('/settings')
    const card = await screen.findByRole('region', { name: 'Account' })
    fireEvent.click(within(card).getByRole('button', { name: 'Send feedback' }))
    return screen.findByRole('dialog', { name: 'Send feedback' })
  }

  it('sends a rating and comment with the page it came from', async () => {
    const dialog = await openFeedback()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Send feedback' }))
    expect(await within(dialog).findByText('Choose a rating.')).toBeTruthy()

    fireEvent.click(within(dialog).getByRole('radio', { name: '4 out of 5: Good' }))
    expect(within(dialog).getByText('Good')).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText(/Anything to add/), {
      target: { value: '  The PDF import worked first time.  ' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send feedback' }))

    expect(await screen.findByText('Thanks for your feedback')).toBeTruthy()
    expect(accountService.sendFeedback).toHaveBeenCalledWith(
      { rating: 4, message: 'The PDF import worked first time.' },
      expect.objectContaining({ page: '/settings', appVersion: 'dev' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Send feedback' })).toBeNull())
  })

  it('keeps what was written when sending fails', async () => {
    accountService.sendFeedback.mockRejectedValueOnce(new Error('We couldn’t send your feedback: offline'))
    const dialog = await openFeedback()

    fireEvent.click(within(dialog).getByRole('radio', { name: '2 out of 5: Needs work' }))
    fireEvent.change(within(dialog).getByLabelText(/Anything to add/), { target: { value: 'Too many taps' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send feedback' }))

    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/offline/)
    expect(within(dialog).getByLabelText(/Anything to add/).value).toBe('Too many taps')
  })

  it('is also in the navigation', async () => {
    signedInAs(PRIYA)
    givePlanner()
    renderApp('/')
    await screen.findByRole('heading', { level: 1, name: /Good morning/ })
    // Sidebar and icon rail are both in the DOM (CSS picks one).
    expect(screen.getAllByRole('button', { name: 'Send feedback' }).length).toBeGreaterThan(0)
  })
})
