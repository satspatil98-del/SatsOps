import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createEmptyData } from '../../data/seed.js'
import { openDashboardTab } from '../../test/dashboard.js'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'

// Friday 11 December 2026, 09:00.
pinToday()

const STORAGE_KEY = 'satsops:v1'

const entry = (title, amount, spentOn, note = '') => {
  const stamp = `${spentOn}T04:00:00.000Z`
  return { id: crypto.randomUUID(), userId: 'local-user', createdAt: stamp, updatedAt: stamp, title, amount, spentOn, note, source: 'manual' }
}

// Two chais and an auto this month (₹170), and rent last month.
const SAMPLE = [entry('Chai', 25, '2026-12-10'), entry('chai', 25, '2026-12-09'), entry('Auto', 120, '2026-12-09', 'To the station'), entry('Rent', 9000, '2026-11-30')]

function startWith(expenses) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...createEmptyData(), expenses }))
}

const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY))

async function renderBurnRate(path = '/expenses') {
  const result = renderApp(path)
  await screen.findByRole('heading', { level: 1, name: 'Burn Rate' })
  return result
}

const region = (name) => screen.getByRole('region', { name })
const total = (label) => screen.getAllByRole('term').find((term) => term.textContent === label).nextElementSibling.textContent
const topRows = () => within(region('Top 10')).getAllByRole('listitem').map((row) => row.textContent)
const shownMonth = () => screen.getByRole('button', { name: 'Earlier month' }).nextElementSibling.textContent
const historyDays = () => within(region('Day by day')).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)

function quickAdd(text) {
  fireEvent.change(screen.getByLabelText('Note a spend'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
}

describe('Burn Rate page', () => {
  it('shows the totals, the Top 10 and every spend by day', async () => {
    startWith(SAMPLE)
    await renderBurnRate()
    expect(total('Today')).toBe('₹0')
    expect(total('Last 7 days')).toBe('₹170')
    expect(total('This month')).toBe('₹170')
    expect(shownMonth()).toBe('December 2026')
    expect(screen.getByText(/spent · 3 spends$/).textContent).toBe('₹170 spent · 3 spends')

    // "Chai" and "chai" are one spend; the auto is bigger.
    expect(topRows()).toEqual(['1Autoonce₹120', '2Chai2 times₹50'])
    expect(within(region('Top 10')).getByText('Biggest burn').parentElement.textContent).toBe('Biggest burnAuto · ₹120once · 71% of December 2026')

    expect(historyDays()).toEqual(['Yesterday₹25', 'Wednesday, 9 December₹145'])
    expect(within(region('Day by day')).getByTitle('To the station')).toBeTruthy()
  })

  it('notes a spend in one line, for today, and adds it everywhere', async () => {
    startWith(SAMPLE)
    await renderBurnRate()
    const xpBefore = saved().xpEvents.length

    fireEvent.change(screen.getByLabelText('Note a spend'), { target: { value: 'chai ₹25' } })
    expect(screen.getByText('Saves Chai · ₹25 for today.')).toBeTruthy()
    fireEvent.submit(screen.getByLabelText('Note a spend').closest('form'))

    expect(await screen.findByText('Added to Burn Rate')).toBeTruthy()
    expect(screen.getByText('Chai · ₹25')).toBeTruthy()
    expect(screen.getByLabelText('Note a spend').value).toBe('')
    expect(total('Today')).toBe('₹25')
    expect(total('This month')).toBe('₹195')
    expect(historyDays()[0]).toBe('Today₹25')
    expect(topRows()).toEqual(['1Autoonce₹120', '2Chai3 times₹75'])

    // Saved as a planner list with no XP: spending is a diary, not a goal.
    expect(saved().expenses.find((expense) => expense.spentOn === '2026-12-11')).toMatchObject({ title: 'Chai', amount: 25, note: '', source: 'manual' })
    expect(saved().xpEvents).toHaveLength(xpBefore)
  })

  it('says what is missing and saves nothing', async () => {
    startWith([])
    await renderBurnRate()
    quickAdd('chai')
    const input = screen.getByLabelText('Note a spend')
    expect(screen.getByText('Add how much it was, like “chai 25”.')).toBeTruthy()
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.value).toBe('chai')

    // Typing again clears the message.
    fireEvent.change(input, { target: { value: 'chai 2' } })
    expect(input.getAttribute('aria-invalid')).toBeNull()
    expect(saved().expenses).toEqual([])
  })

  it('adds a spend for an earlier day with a note', async () => {
    startWith(SAMPLE)
    await renderBurnRate()
    fireEvent.click(screen.getByRole('button', { name: 'Add spend' }))
    const form = within(screen.getByRole('dialog', { name: 'Add a spend' }))
    expect(form.getByLabelText('Day').value).toBe('2026-12-11')

    fireEvent.change(form.getByLabelText('What was it?'), { target: { value: 'movie' } })
    fireEvent.change(form.getByLabelText('Amount (₹)'), { target: { value: '350' } })
    fireEvent.change(form.getByLabelText('Day'), { target: { value: '2026-12-12' } })
    fireEvent.click(form.getByRole('button', { name: 'Add spend' }))
    expect(form.getByText('The date can’t be in the future.')).toBeTruthy()

    fireEvent.change(form.getByLabelText('Day'), { target: { value: '2026-12-05' } })
    fireEvent.change(form.getByLabelText(/^Note/), { target: { value: 'Weekend show' } })
    fireEvent.click(form.getByRole('button', { name: 'Add spend' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add a spend' })).toBeNull())
    expect(historyDays().at(-1)).toBe('Saturday, 5 December₹350')
    expect(topRows()[0]).toBe('1Movieonce₹350')
    expect(total('Last 7 days')).toBe('₹520')
  })

  it('edits and deletes a spend', async () => {
    startWith(SAMPLE)
    await renderBurnRate()
    fireEvent.click(screen.getByRole('button', { name: 'Edit “Auto”' }))
    let form = within(screen.getByRole('dialog', { name: 'Edit spend' }))
    expect(form.getByLabelText('Amount (₹)').value).toBe('120')
    fireEvent.change(form.getByLabelText('Amount (₹)'), { target: { value: '150' } })
    fireEvent.click(form.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Spend updated')).toBeTruthy()
    expect(total('This month')).toBe('₹200')

    fireEvent.click(screen.getByRole('button', { name: 'Edit “Auto”' }))
    form = within(screen.getByRole('dialog', { name: 'Edit spend' }))
    fireEvent.click(form.getByRole('button', { name: 'Delete' }))
    expect(form.getByRole('alert').textContent).toBe('Delete “Auto” permanently? It will leave your totals and Top 10.')
    fireEvent.click(form.getByRole('button', { name: 'Delete spend' }))

    expect(await screen.findByText('Spend deleted')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Edit “Auto”' })).toBeNull()
    expect(total('This month')).toBe('₹50')
    expect(topRows()).toEqual(['1Chai2 times₹50'])
    expect(saved().expenses.map((expense) => expense.title)).toEqual(['Chai', 'chai', 'Rent'])
  })

  it('goes back through earlier months and keeps the month and Top 10 in the address', async () => {
    startWith(SAMPLE)
    const { router } = await renderBurnRate()
    expect(screen.getByRole('button', { name: 'Later month' }).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Earlier month' }))
    await waitFor(() => expect(shownMonth()).toBe('November 2026'))
    expect(router.state.location.search).toBe('?month=2026-11')
    expect(historyDays()).toEqual(['Monday, 30 November₹9,000'])
    expect(topRows()).toEqual(['1Rentonce₹9,000'])
    // November has the oldest spend, so there is nothing earlier.
    expect(screen.getByRole('button', { name: 'Earlier month' }).disabled).toBe(true)
    // This month's totals stay as they are.
    expect(total('This month')).toBe('₹170')

    fireEvent.click(screen.getByRole('radio', { name: 'All time' }))
    await waitFor(() => expect(router.state.location.search).toBe('?month=2026-11&top=all'))
    expect(topRows().map((row) => row.slice(0, 5))).toEqual(['1Rent', '2Auto', '3Chai'])
    expect(within(region('Top 10')).getByText(/of all your spending$/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Later month' }))
    await waitFor(() => expect(shownMonth()).toBe('December 2026'))
    expect(router.state.location.search).toBe('?top=all')
  })

  it('opens the month in the address', async () => {
    startWith(SAMPLE)
    await renderBurnRate('/expenses?month=2026-11')
    expect(shownMonth()).toBe('November 2026')
    expect(historyDays()).toEqual(['Monday, 30 November₹9,000'])
  })

  it('falls back to this month for a month that has not come yet', async () => {
    startWith(SAMPLE)
    await renderBurnRate('/expenses?month=2027-02')
    expect(shownMonth()).toBe('December 2026')
  })

  it('invites someone new to note their first spend', async () => {
    startWith([])
    await renderBurnRate()
    expect(total('Today')).toBe('₹0')
    expect(screen.getByText('Nothing noted in December 2026')).toBeTruthy()
    expect(screen.getByText('No spends in December 2026')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Earlier month' }).disabled).toBe(true)

    quickAdd('25 for chai')
    expect(await within(region('Top 10')).findByText('Biggest burn')).toBeTruthy()
    expect(topRows()).toEqual(['1Chaionce₹25'])
  })
})

describe('Burn Rate on the dashboard', () => {
  const card = () => screen.getByRole('region', { name: 'Burn Rate' })

  it('notes a spend, and shows the month’s biggest burn and the latest spends', async () => {
    startWith(SAMPLE)
    renderApp('/')
    await screen.findByRole('tablist', { name: 'Dashboard sections' })
    await openDashboardTab('Burn Rate')

    expect(within(card()).getByText('3 this month')).toBeTruthy()
    expect(within(card()).getByText('Biggest burn').parentElement.textContent).toMatch(/^Biggest burnAuto · ₹120once · 71% of this month$/)
    expect(within(card()).getAllByRole('listitem').map((row) => row.textContent)).toEqual(['ChaiYesterday₹25', 'chai2 days ago₹25', 'Auto2 days agoTo the station₹120'])

    fireEvent.change(within(card()).getByLabelText('Note a spend'), { target: { value: 'auto 120 rs' } })
    fireEvent.click(within(card()).getByRole('button', { name: 'Add' }))
    expect(await screen.findByText('Added to Burn Rate')).toBeTruthy()
    expect(within(card()).getAllByRole('listitem')[0].textContent).toBe('AutoToday₹120')
    expect(within(card()).getByText('Biggest burn').parentElement.textContent).toBe('Biggest burnAuto · ₹2402 times · 83% of this month')

    // A spend opens for editing in place.
    fireEvent.click(within(card()).getAllByRole('button', { name: 'Edit “Auto”' })[0])
    expect(screen.getByRole('dialog', { name: 'Edit spend' })).toBeTruthy()
  })

  it('links to the Burn Rate page', async () => {
    startWith([])
    const { router } = renderApp('/?tab=burn')
    const link = await within(await screen.findByRole('region', { name: 'Burn Rate' })).findByRole('link', { name: 'Open' })
    fireEvent.click(link)
    await screen.findByRole('heading', { level: 1, name: 'Burn Rate' })
    expect(router.state.location.pathname).toBe('/expenses')
  })
})
