import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'

// Friday 11 December 2026, 09:00
pinToday()

async function renderTasks() {
  const result = renderApp('/tasks')
  await screen.findByRole('heading', { level: 1, name: 'Tasks' })
  return result
}

const group = (name) => screen.getByRole('region', { name: new RegExp(`^${name}`) })
const dialog = (name) => screen.getByRole('dialog', { name })
const xpToNextLevel = () => screen.getAllByRole('link', { name: /XP to next level/ })[0].getAttribute('aria-label')

describe('Tasks page', () => {
  it('groups open tasks by due date', async () => {
    await renderTasks()
    expect(within(group('Overdue')).getByText(/Email Prof. Iyer/)).toBeTruthy()
    expect(within(group('Today')).getByText('Finalise slides for the marketing case competition')).toBeTruthy()
    expect(screen.queryByRole('region', { name: /^Completed/ })).toBeNull()
  })

  it('adds a task with a priority', async () => {
    await renderTasks()
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }))
    const form = dialog('Add task')
    fireEvent.change(within(form).getByLabelText('Title'), { target: { value: 'Book mock GD slot' } })
    fireEvent.click(within(form).getByRole('radio', { name: 'P1 Urgent' }))
    fireEvent.click(within(form).getByRole('button', { name: 'Add task' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add task' })).toBeNull())
    const row = within(group('Today')).getByRole('checkbox', { name: 'Mark “Book mock GD slot” as done' }).closest('li')
    expect(row.textContent).toMatch(/P1.*\+40 XP/)
    expect(screen.getByText('Task added')).toBeTruthy()
  })

  it('keeps the dialog open and explains a missing title', async () => {
    await renderTasks()
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }))
    fireEvent.click(within(dialog('Add task')).getByRole('button', { name: 'Add task' }))
    expect(await screen.findByText('Give the task a title.')).toBeTruthy()
    expect(within(dialog('Add task')).getByLabelText('Title').getAttribute('aria-invalid')).toBe('true')
  })

  it('edits a task', async () => {
    await renderTasks()
    fireEvent.click(screen.getByRole('button', { name: 'Edit “Finalise slides for the marketing case competition”' }))
    const form = dialog('Edit task')
    fireEvent.change(within(form).getByLabelText('Title'), { target: { value: 'Finalise and rehearse case slides' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('checkbox', { name: 'Mark “Finalise and rehearse case slides” as done' })).toBeTruthy()
    expect(screen.queryByText('Finalise slides for the marketing case competition')).toBeNull()
  })

  it('deletes a completed task and removes the XP it earned', async () => {
    await renderTasks()
    const before = xpToNextLevel()
    fireEvent.click(screen.getByRole('checkbox', { name: /Mark “Finalise slides for the marketing case competition” as done/ }))
    await waitFor(() => expect(xpToNextLevel()).not.toBe(before))

    fireEvent.click(screen.getByRole('radio', { name: 'Completed' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete “Finalise slides for the marketing case competition”' }))
    const confirm = dialog('Delete task?')
    expect(within(confirm).getByText(/The 40 XP it earned will be removed/)).toBeTruthy()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete task' }))

    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /“Finalise slides for the marketing case competition”/ })).toBeNull())
    expect(screen.getByText('−40 XP')).toBeTruthy()
    expect(xpToNextLevel()).toBe(before)
  })

  it('filters by search, priority and status', async () => {
    await renderTasks()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search tasks' }), { target: { value: 'no-such-task' } })
    expect(await screen.findByText('No tasks match these filters')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))

    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by priority' }), { target: { value: '1' } })
    const rows = screen.getAllByRole('checkbox', { name: /^Mark “/ })
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) expect(row.closest('li').textContent).toMatch(/P1/)

    fireEvent.click(screen.getByRole('radio', { name: 'Completed' }))
    expect(screen.getAllByRole('checkbox', { name: /as not done/ }).length).toBeGreaterThan(0)
    expect(screen.queryAllByRole('checkbox', { name: /as done$/ })).toHaveLength(0)
  })
})
