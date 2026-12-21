import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createEmptyData } from '../../data/seed.js'
import * as authService from '../../services/authService.js'
import * as cloud from '../../services/cloudPlannerService.js'
import * as pushService from '../../services/pushService.js'
import * as reminderService from '../../services/reminderService.js'
import { storageKeyFor } from '../../services/storage.js'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'

pinToday()

// Signed in, with no request leaving the test.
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
vi.mock('../../services/cloudPlannerService.js', async (importOriginal) => {
  const original = await importOriginal()
  const notSetUp = async () => {
    throw new original.SyncNotSetUpError()
  }
  return { ...original, fetchCloudPlanner: vi.fn(notSetUp), fetchCloudRevision: vi.fn(notSetUp) }
})

// This device (browser permission, service worker, subscription) …
vi.mock('../../services/pushService.js', () => ({
  describeDevice: vi.fn(),
  getDeviceSubscription: vi.fn(),
  requestNotificationPermission: vi.fn(),
  subscribeDevice: vi.fn(),
  unsubscribeDevice: vi.fn(async () => null),
  toDeviceRow: vi.fn(),
}))
// … and the account's side in Supabase.
vi.mock('../../services/reminderService.js', async (importOriginal) => {
  const { RemindersNotSetUpError } = await importOriginal()
  return {
    RemindersNotSetUpError,
    fetchPushPublicKey: vi.fn(),
    saveDevice: vi.fn(async () => {}),
    forgetThisDevice: vi.fn(),
    sendTestReminder: vi.fn(),
    refreshReminders: vi.fn(),
    startReminders: vi.fn(),
    stopReminders: vi.fn(),
    markRemindersOff: vi.fn(async () => {}),
  }
})

const PRIYA = { id: 'acc-priya', email: 'priya@example.com', name: 'Priya Sharma', avatarUrl: null }
const DEVICE = { endpoint: 'https://push.example/phone', p256dh: 'p', auth: 'a' }
const ANDROID_CHROME = { canPush: true, isIos: false, isStandalone: false, permission: 'default' }

/** `subscription` makes this a device with reminders on (so notifications are allowed). */
function openSettings({ reminders, subscription = null, device = subscription ? { ...ANDROID_CHROME, permission: 'granted' } : ANDROID_CHROME } = {}) {
  const data = createEmptyData()
  data.profile.name = PRIYA.name
  if (reminders) data.profile.reminders = reminders
  window.localStorage.setItem(storageKeyFor(PRIYA.id), JSON.stringify(data))
  authService.restoreSession.mockResolvedValue({ account: PRIYA, error: null })
  pushService.describeDevice.mockReturnValue(device)
  pushService.getDeviceSubscription.mockResolvedValue(subscription)
  return renderApp('/settings')
}

const savedReminders = () => JSON.parse(window.localStorage.getItem(storageKeyFor(PRIYA.id))).profile.reminders
const remindersCard = () => screen.findByRole('region', { name: 'Reminders' })

beforeEach(() => {
  vi.clearAllMocks()
  reminderService.fetchPushPublicKey.mockResolvedValue('BPublicKey')
  authService.watchAccount.mockImplementation(async () => () => {})
})

describe('Reminders in Settings', () => {
  it('stays out of sight until reminders are set up in Supabase', async () => {
    reminderService.fetchPushPublicKey.mockRejectedValue(new reminderService.RemindersNotSetUpError())
    openSettings()
    expect(await screen.findByRole('region', { name: 'Account' })).toBeTruthy()
    await waitFor(() => expect(reminderService.fetchPushPublicKey).toHaveBeenCalled())
    expect(screen.queryByRole('region', { name: 'Reminders' })).toBeNull()
  })

  it('keeps the account’s list in step from the moment the workspace opens', async () => {
    openSettings()
    await remindersCard()
    expect(reminderService.startReminders).toHaveBeenCalledWith('acc-priya')
  })

  it('turns reminders on for this device, then offers when, classes and a test', async () => {
    pushService.requestNotificationPermission.mockResolvedValue('granted')
    pushService.subscribeDevice.mockResolvedValue(DEVICE)
    openSettings()
    const card = await remindersCard()
    expect(within(card).getByText('Get a notification 30 minutes before your exams, events and meetings.')).toBeTruthy()

    fireEvent.click(within(card).getByRole('button', { name: 'Turn on' }))

    expect(await screen.findByText('Reminders are on')).toBeTruthy()
    expect(pushService.requestNotificationPermission).toHaveBeenCalled()
    expect(pushService.subscribeDevice).toHaveBeenCalledWith('BPublicKey')
    expect(reminderService.saveDevice).toHaveBeenCalledWith(DEVICE)
    expect(reminderService.refreshReminders).toHaveBeenCalled()
    expect(savedReminders()).toEqual({ isOn: true, leadMinutes: 30, includeClasses: false })
    expect(within(card).getByRole('status').textContent).toBe('On')
    expect(within(card).getByRole('combobox', { name: 'When to remind you' }).value).toBe('30')
    expect(within(card).getByRole('switch', { name: 'Classes too' }).getAttribute('aria-checked')).toBe('false')
    expect(within(card).getByRole('button', { name: 'Send a test' })).toBeTruthy()
  })

  it('stays off and explains when notifications are refused', async () => {
    pushService.requestNotificationPermission.mockResolvedValue('denied')
    openSettings()
    fireEvent.click(within(await remindersCard()).getByRole('button', { name: 'Turn on' }))

    expect(await screen.findByText('Reminders are still off')).toBeTruthy()
    expect(screen.getByText(/Notifications for SatsOps are blocked here/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Turn on' })).toBeNull()
    expect(pushService.subscribeDevice).not.toHaveBeenCalled()
    expect(savedReminders()).toBeUndefined()
  })

  it('says what went wrong when the device can’t be subscribed', async () => {
    pushService.requestNotificationPermission.mockResolvedValue('granted')
    pushService.subscribeDevice.mockRejectedValue(new Error('Registration failed - push service error'))
    openSettings()
    fireEvent.click(within(await remindersCard()).getByRole('button', { name: 'Turn on' }))

    expect(await screen.findByText('Reminders didn’t turn on')).toBeTruthy()
    expect(screen.getByText('Registration failed - push service error')).toBeTruthy()
    expect(savedReminders()).toBeUndefined()
  })

  it('changes when to remind and adds classes, for every device of the account', async () => {
    openSettings({ reminders: { isOn: true }, subscription: { endpoint: DEVICE.endpoint } })
    const card = await remindersCard()
    fireEvent.change(await within(card).findByRole('combobox', { name: 'When to remind you' }), { target: { value: '60' } })
    await waitFor(() => expect(savedReminders()).toEqual({ isOn: true, leadMinutes: 60, includeClasses: false }))
    expect(within(card).getByRole('option', { name: '1 hour before' }).selected).toBe(true)

    fireEvent.click(within(card).getByRole('switch', { name: 'Classes too' }))
    await waitFor(() => expect(savedReminders()).toEqual({ isOn: true, leadMinutes: 60, includeClasses: true }))
    expect(within(card).getByRole('switch', { name: 'Classes too' }).getAttribute('aria-checked')).toBe('true')
  })

  it('sends a test', async () => {
    reminderService.sendTestReminder.mockResolvedValue(2)
    openSettings({ reminders: { isOn: true }, subscription: { endpoint: DEVICE.endpoint } })
    fireEvent.click(await within(await remindersCard()).findByRole('button', { name: 'Send a test' }))
    expect(await screen.findByText('Test reminder on its way')).toBeTruthy()
    expect(screen.getByText('It should reach your 2 devices within a minute.')).toBeTruthy()
  })

  it('turns off on this device, and for the account when it was the last device', async () => {
    reminderService.forgetThisDevice.mockResolvedValue(0)
    openSettings({ reminders: { isOn: true, leadMinutes: 15 }, subscription: { endpoint: DEVICE.endpoint } })
    fireEvent.click(await within(await remindersCard()).findByRole('button', { name: 'Turn off' }))

    expect(await screen.findByText('Reminders are off on this device')).toBeTruthy()
    expect(savedReminders()).toEqual({ isOn: false, leadMinutes: 15, includeClasses: false })
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeTruthy()
  })

  it('keeps the account’s reminders on when other devices still get them', async () => {
    reminderService.forgetThisDevice.mockResolvedValue(1)
    openSettings({ reminders: { isOn: true }, subscription: { endpoint: DEVICE.endpoint } })
    fireEvent.click(await within(await remindersCard()).findByRole('button', { name: 'Turn off' }))

    expect(await screen.findByText('Your other devices get reminders. Turn them on here too.')).toBeTruthy()
    expect(savedReminders().isOn).toBe(true)
  })

  it('tells iPhone users to add SatsOps to the Home Screen first', async () => {
    openSettings({ device: { canPush: false, isIos: true, isStandalone: false, permission: 'default' } })
    const card = await remindersCard()
    expect(within(card).getByText(/tap Share, then Add to Home Screen/)).toBeTruthy()
    expect(within(card).queryByRole('button')).toBeNull()
  })

  it('says when a browser can’t show reminders at all', async () => {
    openSettings({ device: { canPush: false, isIos: false, isStandalone: false, permission: 'default' } })
    expect(within(await remindersCard()).getByText(/This browser can’t show reminders/)).toBeTruthy()
  })
})

describe('Signing out', () => {
  it('stops reminders on this device and, as the last device, switches them off for the account', async () => {
    reminderService.forgetThisDevice.mockResolvedValue(0)
    openSettings({ reminders: { isOn: true }, subscription: { endpoint: DEVICE.endpoint } })
    fireEvent.click(within(await screen.findByRole('region', { name: 'Account' })).getByRole('button', { name: 'Sign out' }))

    expect(await screen.findByText('Signed out')).toBeTruthy()
    expect(reminderService.forgetThisDevice).toHaveBeenCalled()
    expect(reminderService.markRemindersOff).toHaveBeenCalledWith('acc-priya')
    expect(reminderService.stopReminders).toHaveBeenCalled()
  })

  it('still drops this device’s subscription when the account can’t be reached', async () => {
    reminderService.forgetThisDevice.mockRejectedValue(new Error('offline'))
    openSettings({ reminders: { isOn: true }, subscription: { endpoint: DEVICE.endpoint } })
    fireEvent.click(within(await screen.findByRole('region', { name: 'Account' })).getByRole('button', { name: 'Sign out' }))

    expect(await screen.findByText('Signed out')).toBeTruthy()
    expect(pushService.unsubscribeDevice).toHaveBeenCalled()
    expect(cloud.fetchCloudPlanner).toHaveBeenCalled()
  })
})
