import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createEmptyData } from '../../data/seed.js'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'
import { chooseAdd } from '../../test/addMenu.js'

// Friday 11 December 2026, 09:00
pinToday()

const dialog = (name) => screen.getByRole('dialog', { name })
const card = (name) => screen.getByRole('region', { name })
const group = (name) => screen.getByRole('region', { name: new RegExp(`^${name}`) })
const xpToNextLevel = () => Number(screen.getAllByRole('link', { name: /XP to next level/ })[0].getAttribute('aria-label').match(/(\d+) XP to next level/)[1])
const stored = () => JSON.parse(localStorage.getItem('satsops:v1'))

/** A planner with one repeating task, saved before the app opens. */
function plannerWithRepeating(repeat, extra = {}) {
  const planner = createEmptyData()
  planner.profile.name = 'Priya'
  planner.tasks.push({
    id: 'report',
    userId: planner.profile.userId,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    title: 'Weekly report',
    notes: '',
    priority: 2,
    dueDate: '2026-12-04',
    estimatedMinutes: 30,
    category: 'Work',
    status: 'todo',
    completedAt: null,
    source: 'manual',
    sourceFile: null,
    repeat,
    completions: {},
    ...extra,
  })
  localStorage.setItem('satsops:v1', JSON.stringify(planner))
}

async function openHome() {
  const result = renderApp('/')
  await screen.findByRole('heading', { level: 1, name: /Priya/ })
  return result
}

const reportOnHome = () => within(card('Your day')).queryAllByRole('checkbox', { name: /Weekly report/ })

describe('Repeating tasks', () => {
  it('adds a weekly task from the Tasks page; it is listed once, with its rule and next day', async () => {
    renderApp('/tasks')
    await screen.findByRole('heading', { level: 1, name: 'Tasks' })
    chooseAdd('Task')
    const form = dialog('Add task')
    fireEvent.change(within(form).getByLabelText('Title'), { target: { value: 'Submit weekly report' } })
    fireEvent.change(within(form).getByLabelText(/^Due date/), { target: { value: '2026-12-14' } })
    fireEvent.change(within(form).getByLabelText('Repeats'), { target: { value: 'week' } })
    expect(within(form).getByLabelText('First day').value).toBe('2026-12-14')
    expect(within(form).getByRole('button', { name: 'Monday' }).getAttribute('aria-pressed')).toBe('true') // the first day's weekday
    fireEvent.click(within(form).getByRole('button', { name: 'Thursday' }))
    expect(within(form).getByText(/stays on your list one more day, then waits for the next one/)).toBeTruthy()
    fireEvent.click(within(form).getByRole('button', { name: 'Add task' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add task' })).toBeNull())

    const list = group('Next 7 days')
    expect(within(screen.getByRole('main')).getAllByText('Submit weekly report')).toHaveLength(1)
    const row = within(list).getByText('Submit weekly report').closest('li')
    expect(within(row).getByText('Every Mon and Thu')).toBeTruthy()
    expect(within(row).getByText('Mon')).toBeTruthy() // its next day, Monday 14 Dec
    expect(stored().tasks.find((task) => task.title === 'Submit weekly report').repeat).toEqual({ every: 'week', daysOfWeek: [1, 4] })
  })

  it('asks for at least one day for a weekly task, and a first day', async () => {
    renderApp('/tasks')
    await screen.findByRole('heading', { level: 1, name: 'Tasks' })
    chooseAdd('Task')
    const form = dialog('Add task')
    fireEvent.change(within(form).getByLabelText('Title'), { target: { value: 'Gym plan' } })
    fireEvent.change(within(form).getByLabelText('Repeats'), { target: { value: 'week' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Friday' })) // the only day picked: unpick it
    fireEvent.change(within(form).getByLabelText('First day'), { target: { value: '' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add task' }))
    expect(await within(form).findByText('Pick at least one day.')).toBeTruthy()
    expect(within(form).getByText('Choose the first day it’s due.')).toBeTruthy()
  })

  it('on its day it’s on the home screen; ticking earns XP and it comes back next time', async () => {
    plannerWithRepeating({ every: 'week', daysOfWeek: [5] }) // Fridays, from Fri 4 Dec
    const { router } = await openHome()
    expect(reportOnHome()).toHaveLength(1)
    const before = xpToNextLevel()
    fireEvent.click(reportOnHome()[0])
    await waitFor(() => expect(xpToNextLevel()).toBe(before - 25))
    expect(within(card('Your day')).getByRole('checkbox', { name: 'Mark “Weekly report” as not done' })).toBeTruthy()
    expect(Object.keys(stored().tasks[0].completions)).toEqual(['2026-12-11'])

    await router.navigate('/tasks')
    await screen.findByRole('heading', { level: 1, name: 'Tasks' })
    // Open: the next one, next Friday. Done today: under Completed.
    expect(within(group('Next 7 days')).getByText('Weekly report')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Completed' }))
    expect(within(group('Completed')).getByText('Weekly report')).toBeTruthy()

    // Unticking gives the XP back.
    fireEvent.click(within(group('Completed')).getByRole('checkbox', { name: 'Mark “Weekly report” as not done' }))
    await waitFor(() => expect(xpToNextLevel()).toBe(before))
    expect(stored().tasks[0].completions).toEqual({})
  })

  it('not done on its day: it stays one more day as “From yesterday”, then leaves until next time', async () => {
    plannerWithRepeating({ every: 'week', daysOfWeek: [4] }) // Thursdays: Thu 10 Dec wasn't done
    const { unmount } = await openHome()
    const row = reportOnHome()[0].closest('li')
    expect(within(row).getByText('From yesterday')).toBeTruthy()
    expect(within(row).queryByText(/Overdue/)).toBeNull()

    fireEvent.click(reportOnHome()[0]) // done a day late: counts for Thursday
    await waitFor(() => expect(Object.keys(stored().tasks[0].completions)).toEqual(['2026-12-10']))
    unmount()

    vi.setSystemTime(new Date(2026, 11, 12, 9)) // Saturday: Thursday's has had its extra day
    plannerWithRepeating({ every: 'week', daysOfWeek: [4] })
    await openHome()
    expect(reportOnHome()).toHaveLength(0)
  })

  it('a daily task shows once a day; the calendar shows each day, and a past one not done as missed', async () => {
    plannerWithRepeating({ every: 'day' }, { dueDate: '2026-12-08' })
    const { router } = await openHome()
    expect(reportOnHome()).toHaveLength(1)

    await router.navigate('/schedule?view=day&date=2026-12-09')
    const pastDay = await screen.findByRole('region', { name: 'Wednesday 9 December' })
    expect(within(within(pastDay).getByText('Weekly report').closest('li')).getByText('Missed')).toBeTruthy()

    await router.navigate('/schedule?view=day&date=2026-12-14')
    const nextWeek = await screen.findByRole('region', { name: 'Monday 14 December' })
    fireEvent.click(within(nextWeek).getByRole('checkbox', { name: 'Mark “Weekly report” as done' })) // done early
    await waitFor(() => expect(Object.keys(stored().tasks[0].completions)).toEqual(['2026-12-14']))

    await router.navigate('/schedule?view=day&date=2026-12-07')
    const beforeStart = await screen.findByRole('region', { name: 'Monday 7 December' })
    expect(within(beforeStart).queryByText('Weekly report')).toBeNull()
  })

  it('editing from one of its days edits the whole task, from its first day', async () => {
    plannerWithRepeating({ every: 'month', dayOfMonth: 4 }, { dueDate: '2026-11-04' })
    renderApp('/tasks')
    await screen.findByRole('heading', { level: 1, name: 'Tasks' })
    fireEvent.click(screen.getByRole('button', { name: 'Weekly report' }))
    const form = dialog('Edit task')
    expect(within(form).getByLabelText('First day').value).toBe('2026-11-04')
    expect(within(form).getByLabelText('Repeats').value).toBe('month')
    expect(within(form).getByText(/On the 4th of every month/)).toBeTruthy()
    fireEvent.change(within(form).getByLabelText('Title'), { target: { value: 'Pay mess fee' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit task' })).toBeNull())
    expect(stored().tasks[0]).toMatchObject({ title: 'Pay mess fee', dueDate: '2026-11-04', repeat: { every: 'month', dayOfMonth: 4 } })
    const row = within(screen.getByRole('main')).getAllByText('Pay mess fee').map((title) => title.closest('li')).find(Boolean)
    expect(within(row).getByText('Every month on the 4th')).toBeTruthy()
  })

  it('deleting it keeps the XP already earned', async () => {
    plannerWithRepeating({ every: 'week', daysOfWeek: [5] })
    const { router } = await openHome()
    const before = xpToNextLevel()
    fireEvent.click(reportOnHome()[0])
    await waitFor(() => expect(xpToNextLevel()).toBe(before - 25))

    await router.navigate('/tasks')
    await screen.findByRole('heading', { level: 1, name: 'Tasks' })
    fireEvent.click(screen.getByRole('button', { name: 'Delete “Weekly report”' }))
    const confirm = dialog('Delete task?')
    expect(within(confirm).getByText(/stops every future one; the XP you’ve earned from it stays/)).toBeTruthy()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete task' }))
    await waitFor(() => expect(stored().tasks).toEqual([]))
    expect(xpToNextLevel()).toBe(before - 25)
  })
})
