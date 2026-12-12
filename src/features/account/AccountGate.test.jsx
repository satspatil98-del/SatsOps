import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createSeedData } from '../../data/seed.js'
import * as accountService from '../../services/accountService.js'
import * as authService from '../../services/authService.js'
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
}))

const PRIYA = { id: 'acc-priya', email: 'priya@example.com', name: 'Priya Sharma', avatarUrl: null }

/** What Priya saved when she set up on another device. */
const PRIYA_PROFILE = {
  name: 'Priya S',
  occupationType: 'freelancer',
  occupationLabel: 'Designer',
  dayStart: '08:00',
  dayEnd: '22:30',
  startMode: 'fresh',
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
    expect(screen.getByText(/Plans on your other devices stay there/)).toBeTruthy()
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

  it('brings back the sample week for someone who started with it', async () => {
    signedInAs(PRIYA)
    accountService.fetchAccountProfile.mockResolvedValue({ ...PRIYA_PROFILE, startMode: 'sample' })
    renderApp('/')

    expect(await screen.findByText(/This device starts with the sample week/)).toBeTruthy()
    expect(storedPlanner('acc-priya').tasks.length).toBeGreaterThan(0)
  })

  it('keeps the planner already in this browser', async () => {
    signedInAs(PRIYA)
    accountService.fetchAccountProfile.mockResolvedValue(PRIYA_PROFILE)
    const old = createSeedData()
    old.tasks[0].title = 'My own task from before'
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(old))
    renderApp('/tasks')

    expect(await screen.findByText('My own task from before')).toBeTruthy()
    expect(screen.getByText(/kept the planner already in this browser/)).toBeTruthy()
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(storedPlanner('acc-priya').profile.name).toBe('Priya S')
  })

  it('shows the form, pre-filled, when this browser’s old planner can’t be read', async () => {
    signedInAs(PRIYA)
    accountService.fetchAccountProfile.mockResolvedValue(PRIYA_PROFILE)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...createSeedData(), schemaVersion: 99 }))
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

describe('first sign-in on this device', () => {
  it('sets up an empty planner from the person’s answers', async () => {
    signedInAs(PRIYA)
    renderApp('/')

    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Priya' })).toBeTruthy()
    expect(screen.getByLabelText('Your name').value).toBe('Priya Sharma')
    expect(screen.queryByRole('radio', { name: /Keep what’s on this device/ })).toBeNull()

    // A way to start is required.
    fireEvent.click(screen.getByRole('button', { name: 'Create my planner' }))
    expect(await screen.findByText('Choose how to start.')).toBeTruthy()
    expect(accountService.saveAccountProfile).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('radio', { name: 'Working professional' }))
    fireEvent.change(screen.getByLabelText(/Course or role/), { target: { value: 'Product analyst' } })
    fireEvent.change(screen.getByLabelText('Starts at'), { target: { value: '06:30' } })
    fireEvent.click(screen.getByRole('radio', { name: /Start fresh/ }))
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
    expect(screen.getByText('No habits yet')).toBeTruthy()

    const planner = storedPlanner('acc-priya')
    expect(planner.tasks).toEqual([])
    expect(planner.profile).toMatchObject({ name: 'Priya Sharma', occupationType: 'professional', dayStart: '06:30' })
  })

  it('can start with the sample week under the person’s own name', async () => {
    signedInAs(PRIYA)
    renderApp('/')

    fireEvent.click(await screen.findByRole('radio', { name: /Explore with sample data/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Create my planner' }))

    expect(await screen.findByRole('heading', { level: 1, name: /Good morning, Priya/ })).toBeTruthy()
    expect(storedPlanner('acc-priya').tasks.length).toBeGreaterThan(0)
  })

  it('offers to keep the planner already in this browser', async () => {
    signedInAs(PRIYA)
    const old = createSeedData()
    old.tasks[0].title = 'My own task from before'
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(old))
    renderApp('/tasks')

    const keep = await screen.findByRole('radio', { name: /Keep what’s on this device/ })
    expect(keep.checked).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Create my planner' }))

    expect(await screen.findByText('My own task from before')).toBeTruthy()
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(storedPlanner('acc-priya').profile.name).toBe('Priya Sharma')
  })

  it('keeps the form and explains when the profile can’t be saved', async () => {
    signedInAs(PRIYA)
    accountService.saveAccountProfile.mockRejectedValueOnce(new Error('We couldn’t save your profile: offline'))
    renderApp('/')

    fireEvent.click(await screen.findByRole('radio', { name: /Start fresh/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Create my planner' }))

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
