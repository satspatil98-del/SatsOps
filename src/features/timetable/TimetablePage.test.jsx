import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'

// Friday 11 December 2026, 09:00
pinToday()

async function renderTimetable() {
  const result = renderApp('/timetable')
  await screen.findByRole('heading', { level: 1, name: 'Fixed Timetable' })
  return result
}

const dialog = (name) => screen.getByRole('dialog', { name })
const eventsCard = () => screen.getByRole('region', { name: 'Exams and events' })
const weeklyCard = () => screen.getByRole('region', { name: 'Weekly timetable' })
// The grid (≥ lg) and the day list (< lg) are both in the DOM; CSS shows one.
const blocks = (name) => within(weeklyCard()).queryAllByRole('button', { name })

describe('Fixed Timetable page', () => {
  it('lists upcoming exams with a countdown and the weekly grid', async () => {
    await renderTimetable()
    const quiz = within(eventsCard()).getByRole('button', { name: /Business Analytics quiz/ })
    expect(quiz.textContent).toMatch(/Exam/)
    expect(quiz.textContent).toMatch(/in 4 days/)
    expect(within(eventsCard()).getByText('1 exam coming up')).toBeTruthy()
    expect(blocks(/^Corporate Strategy, 9:00 am to 10:30 am/i).length).toBeGreaterThan(0)
    expect(within(weeklyCard()).getByText('15 blocks a week')).toBeTruthy()
  })

  it('adds a weekly class', async () => {
    await renderTimetable()
    fireEvent.click(screen.getByRole('button', { name: 'Add class' }))
    const form = dialog('Add class or commitment')
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Business Law' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Monday' }))
    fireEvent.click(within(form).getByRole('button', { name: 'Wednesday' }))
    expect(within(form).getByRole('button', { name: 'Monday' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.change(within(form).getByLabelText('Starts'), { target: { value: '15:00' } })
    fireEvent.change(within(form).getByLabelText('Ends'), { target: { value: '16:30' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add to timetable' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add class or commitment' })).toBeNull())
    // 2 days × 2 layouts
    expect(blocks(/^Business Law, 3:00 pm to 4:30 pm/i)).toHaveLength(4)
    expect(within(weeklyCard()).getByText('17 blocks a week')).toBeTruthy()
  })

  it('needs at least one day and an end after the start', async () => {
    await renderTimetable()
    fireEvent.click(screen.getByRole('button', { name: 'Add class' }))
    const form = dialog('Add class or commitment')
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Yoga' } })
    fireEvent.change(within(form).getByLabelText('Ends'), { target: { value: '08:00' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add to timetable' }))
    expect(await within(form).findByText('Pick at least one day.')).toBeTruthy()
    expect(within(form).getByText('End time must be after the start time.')).toBeTruthy()
  })

  it('edits and removes a recurring class', async () => {
    await renderTimetable()
    fireEvent.click(blocks(/^Football practice/)[0])
    const form = dialog('Edit class or commitment')
    fireEvent.change(within(form).getByLabelText(/^Location/), { target: { value: 'Sports complex' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit class or commitment' })).toBeNull())
    expect(within(weeklyCard()).getAllByText('Sports complex').length).toBeGreaterThan(0)

    fireEvent.click(blocks(/^Football practice/)[0])
    fireEvent.click(within(dialog('Edit class or commitment')).getByRole('button', { name: 'Remove' }))
    expect(within(dialog('Edit class or commitment')).getByRole('alert').textContent).toMatch(/every week/)
    fireEvent.click(within(dialog('Edit class or commitment')).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(blocks(/^Football practice/)).toHaveLength(0))
  })

  it('adds an exam, then deletes it', async () => {
    await renderTimetable()
    fireEvent.click(screen.getByRole('button', { name: 'Add exam or event' }))
    const form = dialog('Add exam or event')
    expect(within(form).getByRole('radio', { name: 'Exam' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Corporate Finance end-term exam' } })
    fireEvent.change(within(form).getByLabelText('Date'), { target: { value: '2026-12-21' } })
    fireEvent.change(within(form).getByLabelText(/^Starts/), { target: { value: '10:00' } })
    fireEvent.change(within(form).getByLabelText(/^Ends/), { target: { value: '13:00' } })
    fireEvent.change(within(form).getByLabelText(/^Location/), { target: { value: 'Exam Hall B' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add exam' }))

    const row = await within(eventsCard()).findByRole('button', { name: /Corporate Finance end-term exam/ })
    expect(row.textContent).toMatch(/in 10 days/)
    expect(row.textContent).toMatch(/Exam Hall B/)
    expect(within(eventsCard()).getByText('2 exams coming up')).toBeTruthy()

    fireEvent.click(row)
    fireEvent.click(within(dialog('Edit exam or event')).getByRole('button', { name: 'Delete' }))
    fireEvent.click(within(dialog('Edit exam or event')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(within(eventsCard()).queryByRole('button', { name: /Corporate Finance end-term exam/ })).toBeNull())
  })
})
