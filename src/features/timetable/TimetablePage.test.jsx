import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'
import { chooseAdd } from '../../test/addMenu.js'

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
    chooseAdd('Class')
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

  it('a class starting later says when it starts, and an ended one says so', async () => {
    await renderTimetable()
    chooseAdd('Class')
    const form = dialog('Add class or commitment')
    expect(within(form).getByLabelText('First day').value).toBe('2026-12-11') // today
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Spanish' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Tuesday' }))
    fireEvent.change(within(form).getByLabelText('First day'), { target: { value: '2027-01-05' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add to timetable' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add class or commitment' })).toBeNull())
    expect(blocks(/^Spanish, 9:00 am to 10:00 am, From 5 Jan 2027/)).toHaveLength(2)

    fireEvent.click(blocks(/^Football practice/)[0])
    const edit = dialog('Edit class or commitment')
    expect(within(edit).getByLabelText('First day').value).toBe('2026-10-27') // the sample started 45 days ago
    fireEvent.change(within(edit).getByLabelText(/^Last day/), { target: { value: '2026-10-01' } })
    fireEvent.click(within(edit).getByRole('button', { name: 'Save changes' }))
    expect(await within(edit).findByText('The last day can’t be before the first day.')).toBeTruthy()
    fireEvent.change(within(edit).getByLabelText(/^Last day/), { target: { value: '2026-12-01' } })
    fireEvent.click(within(edit).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit class or commitment' })).toBeNull())
    expect(blocks(/^Football practice, 5:00 pm to 6:30 pm, Ended 1 Dec 2026/)).toHaveLength(2)
    expect(within(weeklyCard()).getByText('15 blocks a week')).toBeTruthy() // +1 Spanish, −1 football
  })

  it('needs at least one day and an end after the start', async () => {
    await renderTimetable()
    chooseAdd('Class')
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
    expect(within(dialog('Edit class or commitment')).getByRole('alert').textContent).toMatch(/takes it off every week, past ones too/)
    fireEvent.click(within(dialog('Edit class or commitment')).getByRole('button', { name: 'Remove completely' }))
    await waitFor(() => expect(blocks(/^Football practice/)).toHaveLength(0))
  })

  it('stops a class from today, keeping its past weeks on the calendar', async () => {
    const { router } = await renderTimetable()
    fireEvent.click(blocks(/^Football practice/)[0])
    fireEvent.click(within(dialog('Edit class or commitment')).getByRole('button', { name: 'Remove' }))
    expect(within(dialog('Edit class or commitment')).getByRole('alert').textContent).toMatch(/keeps the sessions you’ve had on your calendar/)
    fireEvent.click(within(dialog('Edit class or commitment')).getByRole('button', { name: 'Stop from today' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit class or commitment' })).toBeNull())
    expect(await screen.findByText('Stopped from today')).toBeTruthy()
    // Friday 11 Dec, no football today: it ended yesterday, and it no longer counts towards the week.
    expect(blocks(/^Football practice, .*Ended 10 Dec 2026/).length).toBeGreaterThan(0)
    expect(within(weeklyCard()).getByText('14 blocks a week')).toBeTruthy()

    const football = (name) => within(screen.getByRole('region', { name })).queryAllByRole('button', { name: /^Football practice/ })
    await router.navigate('/schedule?view=day&date=2026-12-05')
    expect(await screen.findByRole('region', { name: 'Saturday 5 December' })).toBeTruthy()
    expect(football('Saturday 5 December')).toHaveLength(1)
    await router.navigate('/schedule?view=day&date=2026-12-12')
    expect(await screen.findByRole('region', { name: 'Saturday 12 December' })).toBeTruthy()
    expect(football('Saturday 12 December')).toHaveLength(0)
  })

  it('a class that hasn’t had a session yet can only be removed', async () => {
    await renderTimetable()
    chooseAdd('Class')
    const form = dialog('Add class or commitment')
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Yoga' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Sunday' }))
    fireEvent.click(within(form).getByRole('button', { name: 'Add to timetable' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add class or commitment' })).toBeNull())

    fireEvent.click(blocks(/^Yoga/)[0])
    fireEvent.click(within(dialog('Edit class or commitment')).getByRole('button', { name: 'Remove' }))
    expect(within(dialog('Edit class or commitment')).getByRole('alert').textContent).toMatch(/from every week of your timetable\?/)
    expect(within(dialog('Edit class or commitment')).queryByRole('button', { name: 'Stop from today' })).toBeNull()
    fireEvent.click(within(dialog('Edit class or commitment')).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(blocks(/^Yoga/)).toHaveLength(0))
  })

  it('adds an exam, then deletes it', async () => {
    await renderTimetable()
    chooseAdd('Exam or event')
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
