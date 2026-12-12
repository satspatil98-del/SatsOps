import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { NAV_ITEMS } from './config/navigation.js'
import { STORAGE_KEY } from './services/storage.js'
import { showWholeDay } from './test/dashboard.js'
import { renderApp } from './test/renderApp.jsx'

const levelCard = () => screen.getByRole('region', { name: /^Level \d+$/ })

async function renderDashboard() {
  const result = renderApp('/')
  await screen.findByRole('heading', { level: 1, name: /Good (morning|afternoon|evening), Aarav/ })
  // These tests use the real clock, so open the whole day: every task is then on screen.
  showWholeDay()
  return result
}

describe('navigation', () => {
  it.each(NAV_ITEMS.filter((item) => item.path !== '/'))('renders the $label page', async ({ path, label }) => {
    renderApp(path)
    expect(await screen.findByRole('heading', { level: 1, name: label })).toBeTruthy()
  })

  it('shows every navigation item in the sidebar, linked to its page', async () => {
    await renderDashboard()
    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0]
    for (const item of NAV_ITEMS.filter((navItem) => navItem.section !== 'system')) {
      expect(within(nav).getByRole('link', { name: new RegExp(item.label) }).getAttribute('href')).toBe(item.path)
    }
  })

  it('shows a not-found page for unknown routes', async () => {
    renderApp('/does-not-exist')
    expect(await screen.findByText('Page not found')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to dashboard' }).getAttribute('href')).toBe('/')
  })

  it('opens and closes the mobile navigation drawer', async () => {
    await renderDashboard()
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    const drawer = screen.getByRole('dialog', { name: 'Navigation' })
    expect(drawer).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Navigation' })).toBeNull()
  })
})

describe('dashboard', () => {
  it('renders every widget with sample data', async () => {
    await renderDashboard()
    for (const name of ['Your day', 'Habits', 'Coming up', 'This week']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy()
    }
    expect(screen.getByRole('img', { name: /^Today \d+% done/ })).toBeTruthy()
    expect(within(levelCard()).getByText('2,585 XP earned in total')).toBeTruthy()
  })

  it('awards XP for completing a task and reverses it when reopened', async () => {
    await renderDashboard()
    const checkbox = screen.getByRole('checkbox', { name: /Mark “Finalise slides for the marketing case competition” as done/ })

    fireEvent.click(checkbox)
    await waitFor(() => expect(within(levelCard()).getByText('2,625 XP earned in total')).toBeTruthy())
    expect(await screen.findByText('+40 XP')).toBeTruthy()

    fireEvent.click(screen.getByRole('checkbox', { name: /Mark “Finalise slides for the marketing case competition” as not done/ }))
    await waitFor(() => expect(within(levelCard()).getByText('2,585 XP earned in total')).toBeTruthy())
  })

  it('awards a streak bonus when a habit check-in reaches 7 days', async () => {
    await renderDashboard()
    fireEvent.click(screen.getByRole('button', { name: 'Check in Aptitude practice for today' }))
    await waitFor(() => expect(within(levelCard()).getByText('2,645 XP earned in total')).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Undo today’s check-in for Aptitude practice' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('levels up and changes rank at 2,700 XP', async () => {
    await renderDashboard()
    const titles = [
      'Finalise slides for the marketing case competition', // +40
      'Revise DCF valuation for the finance mock interview', // +25
      'Update CV with summer internship impact metrics', // +25
      'Email Prof. Iyer about the project extension', // +25 → 2,700
    ]
    for (const title of titles) {
      fireEvent.click(screen.getByRole('checkbox', { name: `Mark “${title}” as done` }))
      await waitFor(() => screen.getByRole('checkbox', { name: `Mark “${title}” as not done` }))
    }
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Level 10' })).toBeTruthy())
    expect(screen.getByText('Level 10 reached')).toBeTruthy()
    expect(screen.getByText('New rank unlocked: Specialist')).toBeTruthy()
  })

  it('persists progress across reloads', async () => {
    const { unmount } = await renderDashboard()
    fireEvent.click(screen.getByRole('checkbox', { name: /Mark “Call home” as done/ }))
    await waitFor(() => expect(within(levelCard()).getByText('2,595 XP earned in total')).toBeTruthy())
    unmount()

    await renderDashboard()
    expect(within(levelCard()).getByText('2,595 XP earned in total')).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: /Mark “Call home” as not done/ }).checked).toBe(true)
  })
})

describe('settings', () => {
  it('switches theme and saves the choice', async () => {
    renderApp('/settings')
    fireEvent.click(await screen.findByRole('radio', { name: 'Dark' }))
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(true))
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)).profile.theme).toBe('dark')

    fireEvent.click(screen.getByRole('radio', { name: 'Light' }))
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(false))
  })

  it('shows no account, feedback or clear controls when sign-in is off', async () => {
    renderApp('/settings')
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    expect(screen.queryByRole('region', { name: 'Account' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Send feedback' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear…' })).toBeNull()
  })

  it('resets sample data after confirmation', async () => {
    await renderDashboard()
    fireEvent.click(screen.getByRole('checkbox', { name: /Mark “Call home” as done/ }))
    await waitFor(() => expect(within(levelCard()).getByText('2,595 XP earned in total')).toBeTruthy())

    fireEvent.click(screen.getAllByRole('link', { name: 'Settings' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Reset…' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reset data' }))
    expect(await screen.findByText('Sample data restored')).toBeTruthy()

    fireEvent.click(screen.getAllByRole('link', { name: 'Dashboard' })[0])
    await waitFor(() => expect(within(levelCard()).getByText('2,585 XP earned in total')).toBeTruthy())
  })
})
