import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'
import { openDashboardTab } from '../../test/dashboard.js'

// The dashboard's parts for the Habit Tracker, Goals and Achievements stay hidden until those areas
// are built. These tests switch them on, so they keep working for the day they ship.
vi.mock('../../config/navigation.js', async (importOriginal) => ({
  ...(await importOriginal()),
  isFeatureAvailable: () => true,
}))

// Friday 11 December 2026, 09:00
pinToday()

const card = (name) => screen.getByRole('region', { name })

async function renderDashboard() {
  renderApp('/')
  await screen.findByRole('heading', { level: 1, name: 'Good morning, Aarav' })
}

describe('dashboard, once habits, goals and achievements are built', () => {
  it('counts habits in today’s rings and shows the best streak', async () => {
    await renderDashboard()
    expect(screen.getByRole('img', { name: /^Today \d+% done: \d+ of \d+ tasks and \d+ of \d+ habits$/ })).toBeTruthy()
    const today = card('Good morning, Aarav')
    expect(within(today).getByText('Habits')).toBeTruthy()
    expect(within(today).getByText('Best streak')).toBeTruthy()
    expect(within(today).queryByText('Free time')).toBeNull()
  })

  it('checks in a habit from the Habits card', async () => {
    await renderDashboard()
    const habits = card('Habits')
    const meta = () => within(habits).getByText(/ of \d+ today$/).textContent
    const before = Number(meta().split(' ')[0])
    fireEvent.click(within(habits).getByRole('button', { name: 'Check in Aptitude practice for today' }))
    await waitFor(() =>
      expect(within(habits).getByRole('button', { name: 'Undo today’s check-in for Aptitude practice' }).getAttribute('aria-pressed')).toBe('true'),
    )
    expect(Number(meta().split(' ')[0])).toBe(before + 1)
  })

  it('awards a streak bonus when a habit check-in reaches 7 days', async () => {
    await renderDashboard()
    const level = screen.getByRole('region', { name: /^Level \d+$/ })
    expect(within(level).getByText('2,585 XP earned in total')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Check in Aptitude practice for today' }))
    // 10 XP for the check-in and 50 for reaching a 7-day streak.
    await waitFor(() => expect(within(level).getByText('2,645 XP earned in total')).toBeTruthy())
  })

  it('shows habit stats and goals for the week, and links the level to Achievements', async () => {
    await renderDashboard()
    await openDashboardTab('This week')
    const week = card('This week')
    for (const label of ['Tasks finished', 'Habit check-ins', 'Best streak', 'Daily average']) {
      expect(within(week).getByText(label)).toBeTruthy()
    }
    expect(within(week).getByText('Secure a final placement offer')).toBeTruthy()
    expect(within(week).getByRole('link', { name: 'All goals' }).getAttribute('href')).toBe('/goals')
    expect(screen.getByRole('link', { name: /Latest badge/ }).getAttribute('href')).toBe('/achievements')
    for (const link of screen.getAllByRole('link', { name: /View achievements/ })) {
      expect(link.getAttribute('href')).toBe('/achievements')
    }
  })
})
