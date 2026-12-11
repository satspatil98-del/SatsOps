import { describe, expect, it } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'

// Friday 11 December 2026, 09:00
pinToday()

async function renderDashboard() {
  const result = renderApp('/')
  await screen.findByRole('heading', { level: 1, name: 'Good morning, Aarav' })
  return result
}

const card = (name) => screen.getByRole('region', { name })

describe('dashboard (Phase 2)', () => {
  it('adds a task from the header, due today', async () => {
    await renderDashboard()
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }))
    const dialog = screen.getByRole('dialog', { name: 'Add task' })
    expect(within(dialog).getByLabelText(/^Due date/).value).toBe('2026-12-11')
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Print hall ticket' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add task' }))

    expect(await within(card('Today’s tasks')).findByRole('checkbox', { name: 'Mark “Print hall ticket” as done' })).toBeTruthy()
  })

  it('opens Add from photo from the header', async () => {
    await renderDashboard()
    fireEvent.click(screen.getByRole('button', { name: 'Add from photo' }))
    expect(screen.getByRole('dialog', { name: 'Add from photo' })).toBeTruthy()
  })

  it('edits a task from Today’s tasks', async () => {
    await renderDashboard()
    fireEvent.click(within(card('Today’s tasks')).getByRole('button', { name: 'Finalise slides for the marketing case competition' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit task' })
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Finalise case slides' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(await within(card('Today’s tasks')).findByRole('checkbox', { name: 'Mark “Finalise case slides” as done' })).toBeTruthy()
  })

  it('shows upcoming exams and events under Coming up', async () => {
    await renderDashboard()
    const comingUp = within(card('Today’s tasks')).getByText('Coming up').parentElement
    const quiz = within(comingUp).getByText('Business Analytics quiz').closest('li')
    expect(within(quiz).getByLabelText('Exam')).toBeTruthy()
    expect(quiz.textContent).toMatch(/Tue/)
    expect(within(comingUp).getByText('Guest lecture: Careers in fintech')).toBeTruthy()
  })

  it('puts today’s timed exams on the schedule and in the summary', async () => {
    const { router } = renderApp('/timetable')
    await screen.findByRole('heading', { level: 1, name: 'Fixed Timetable' })
    fireEvent.click(screen.getByRole('button', { name: 'Add exam or event' }))
    const dialog = screen.getByRole('dialog', { name: 'Add exam or event' })
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Statistics retest' } })
    fireEvent.change(within(dialog).getByLabelText(/^Starts/), { target: { value: '17:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add exam' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add exam or event' })).toBeNull())

    await act(() => router.navigate('/'))
    await screen.findByRole('heading', { level: 1, name: 'Good morning, Aarav' })
    const timeline = card('Today’s schedule')
    const item = within(timeline).getByText('Statistics retest').closest('li')
    expect(item.textContent).toMatch(/5:00 pm/i)
    expect(item.textContent).toMatch(/6:00 pm/i)
    expect(within(item).getByText('Exam')).toBeTruthy()
    expect(screen.getByText(/1 exam/)).toBeTruthy()
  })
})
