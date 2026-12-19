import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'
import { chooseAdd } from '../../test/addMenu.js'
import { showWholeDay } from '../../test/dashboard.js'

// Friday 11 December 2026, 09:00
pinToday()

async function renderDashboard(greeting = 'Good morning, Aarav') {
  const result = renderApp('/')
  await screen.findByRole('heading', { level: 1, name: greeting })
  return result
}

/** Move the pinned clock to another time today (Friday 11 December 2026). */
const setTime = (hours, minutes = 0) => vi.setSystemTime(new Date(2026, 11, 11, hours, minutes))

const card = (name) => screen.getByRole('region', { name })

describe('dashboard (Phase 2)', () => {
  it('adds a task from the header, due today', async () => {
    await renderDashboard()
    chooseAdd('Task')
    const dialog = screen.getByRole('dialog', { name: 'Add task' })
    expect(within(dialog).getByLabelText(/^Due date/).value).toBe('2026-12-11')
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Print hall ticket' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add task' }))

    expect(await within(card('Your day')).findByRole('checkbox', { name: 'Mark “Print hall ticket” as done' })).toBeTruthy()
  })

  it('opens Add from photo from the header', async () => {
    await renderDashboard()
    chooseAdd('From a photo')
    expect(screen.getByRole('dialog', { name: 'Add from a photo' })).toBeTruthy()
  })

  it('edits a task from Your day', async () => {
    await renderDashboard()
    showWholeDay()
    fireEvent.click(within(card('Your day')).getByRole('button', { name: 'Finalise slides for the marketing case competition' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit task' })
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Finalise case slides' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(await within(card('Your day')).findByRole('checkbox', { name: 'Mark “Finalise case slides” as done' })).toBeTruthy()
  })

  it('shows upcoming exams and events under Coming up', async () => {
    await renderDashboard()
    const comingUp = card('Coming up')
    const quiz = within(comingUp).getByText('Business Analytics quiz').closest('li')
    expect(within(quiz).getByLabelText('Exam')).toBeTruthy()
    expect(quiz.textContent).toMatch(/Tue/)
    expect(within(comingUp).getByText('Guest lecture: Careers in fintech')).toBeTruthy()
  })

  it('puts today’s timed exams on the schedule and in the summary', async () => {
    const { router } = renderApp('/timetable')
    await screen.findByRole('heading', { level: 1, name: 'Fixed Timetable' })
    chooseAdd('Exam or event')
    const dialog = screen.getByRole('dialog', { name: 'Add exam or event' })
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Statistics retest' } })
    fireEvent.change(within(dialog).getByLabelText(/^Starts/), { target: { value: '17:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add exam' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add exam or event' })).toBeNull())

    await act(() => router.navigate('/'))
    await screen.findByRole('heading', { level: 1, name: 'Good morning, Aarav' })
    showWholeDay()
    const item = within(card('Your day')).getByText('Statistics retest').closest('li')
    expect(item.textContent).toMatch(/5:00 pm/i)
    expect(item.textContent).toMatch(/6:00 pm/i)
    expect(within(item).getByText('Exam')).toBeTruthy()
    expect(screen.getByText(/1 exam/)).toBeTruthy()
  })
})

describe('dashboard (Phase 3c)', () => {
  it('shows today’s progress in the rings and updates them when a task is ticked', async () => {
    await renderDashboard()
    const rings = screen.getByRole('img', { name: /^Today \d+% done/ })
    const before = rings.getAttribute('aria-label')
    const [, tasksDone] = before.match(/: (\d+) of \d+ tasks/)

    showWholeDay()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark “Call home” as done' }))
    await waitFor(() => expect(rings.getAttribute('aria-label')).toMatch(new RegExp(`: ${Number(tasksDone) + 1} of \\d+ tasks`)))
  })

  it('shows what’s on now, then the next few items, with the rest folded away', async () => {
    await renderDashboard()
    const day = card('Your day')
    const ahead = within(day).getByRole('list', { name: 'Coming up today' })
    const rows = within(ahead).getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    expect(rows[0].textContent).toMatch(/Now · until 10:30 am/)
    expect(rows[0].textContent).toMatch(/Corporate Strategy/)
    expect(within(day).queryByText(/^Next ·/)).toBeNull()

    fireEvent.click(within(day).getByRole('button', { name: 'Show 4 more items today' }))
    expect(within(ahead).getAllByRole('listitem')).toHaveLength(8)
    expect(within(ahead).getByText('Read 20 pages of current book')).toBeTruthy()

    fireEvent.click(within(day).getByRole('button', { name: 'Show less' }))
    expect(within(ahead).getAllByRole('listitem')).toHaveLength(4)
  })

  it('flags the next item and folds away what’s finished', async () => {
    setTime(15, 40)
    await renderDashboard('Good afternoon, Aarav')
    const day = card('Your day')
    const ahead = within(day).getByRole('list', { name: 'Coming up today' })
    const [next] = within(ahead).getAllByRole('listitem')
    expect(next.textContent).toMatch(/Next · in 35m/)
    expect(next.textContent).toMatch(/Update CV with summer internship impact metrics/)

    // Classes that have ended sit under "Earlier today"; a planned task whose time has passed moves to "Any time today".
    expect(within(day).queryByText('Corporate Strategy')).toBeNull()
    const earlierToggle = within(day).getByRole('button', { name: 'Earlier today · 3 items' })
    fireEvent.click(earlierToggle)
    expect(earlierToggle.getAttribute('aria-expanded')).toBe('true')
    const earlier = within(day).getByRole('list', { name: 'Earlier today' })
    expect(within(earlier).getByText('Corporate Strategy')).toBeTruthy()
    expect(within(within(day).getByRole('list', { name: 'Any time today' })).getByText('Email Prof. Iyer about the project extension')).toBeTruthy()
  })

  it('keeps features still to come off the home screen', async () => {
    await renderDashboard()
    // No Habits card, goals or badges until the Habit Tracker, Goals and Achievements are built.
    expect(screen.queryByRole('region', { name: 'Habits' })).toBeNull()
    expect(screen.queryByRole('link', { name: /All goals|Habit tracker|Latest badge/ })).toBeNull()
    expect(screen.queryByText(/Phase \d/)).toBeNull()
    // The rings count tasks only, beside what is left of the day.
    expect(screen.getByRole('img', { name: /^Today \d+% done: \d+ of \d+ tasks$/ })).toBeTruthy()
    const today = card('Good morning, Aarav')
    expect(within(today).queryByText('Habits')).toBeNull()
    expect(within(today).getByText('Commitments').nextSibling.textContent).toMatch(/^\d+ left$/)
    expect(within(today).getByText('Free time').nextSibling.textContent).toMatch(/^(\d+h)? ?(\d+m)?$|^None$/)
    // The level in the top bar is not a link to the Achievements page yet.
    expect(screen.queryByRole('link', { name: /View achievements/ })).toBeNull()
  })

  it('shows the week’s XP and stats, and counts today’s XP as it’s earned', async () => {
    await renderDashboard()
    const week = card('This week')
    const chart = within(week).getByRole('img', { name: /^XP earned per day over the last 7 days/ })
    const todayXp = () => Number(chart.getAttribute('aria-label').match(/Fri (\d+) XP$/)[1])
    const before = todayXp()
    for (const label of ['Tasks finished', 'Days with XP', /^Best day · \w{3}$/, 'Daily average']) {
      expect(within(week).getByText(label)).toBeTruthy()
    }
    expect(within(week).queryByText(/Habit check-ins|Best streak|Goals/)).toBeNull()

    showWholeDay()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark “Call home” as done' }))
    await waitFor(() => expect(todayXp()).toBe(before + 10))
  })

  it('colours the background and the Today card’s sky with the time of day', async () => {
    const { container } = await renderDashboard()
    expect(container.querySelector('[data-period]').dataset.period).toBe('day')
    const today = card('Good morning, Aarav')
    expect(today.querySelector('[data-period]').dataset.period).toBe('day')
    expect(today.classList.contains('dark')).toBe(false)
  })

  it('switches to the night sky in the evening, with the Today card in night colours', async () => {
    setTime(21, 30)
    const { container } = await renderDashboard('Good evening, Aarav')
    expect(container.querySelector('[data-period]').dataset.period).toBe('night')
    const today = card('Good evening, Aarav')
    expect(today.querySelector('[data-period]').dataset.period).toBe('night')
    // After sunset the card uses the dark text colours, even in the light theme.
    expect(today.classList.contains('dark')).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    // Dialogs opened from the card keep the app's own theme.
    chooseAdd('Task')
    expect(today.contains(screen.getByRole('dialog', { name: 'Add task' }))).toBe(false)
  })
})
