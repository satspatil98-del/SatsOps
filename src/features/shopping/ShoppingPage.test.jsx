import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createEmptyData } from '../../data/seed.js'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'
import { openDashboardTab } from '../../test/dashboard.js'

// Friday 11 December 2026, 09:00. The sample list (data/seed.js):
// High: formal shoes ₹3,499 (need by Wed) and a charger ₹2,199 = ₹5,698
// Medium: jacket ₹2,999 and earphones ₹1,899 = ₹4,898
// Low: 2 × desk plant ₹349 and a board game ₹1,299 = ₹1,997
// Bought: printer paper ₹320 on 9 Dec (this week), 2 × highlighters ₹150 on 29 Nov (Shopped only)
pinToday()

async function renderCartCompass(path = '/shopping') {
  const result = renderApp(path)
  await screen.findByRole('heading', { level: 1, name: 'Cart Compass' })
  return result
}

const region = (name) => screen.getByRole('region', { name: new RegExp(`^${name}`) })
const dialog = (name) => screen.getByRole('dialog', { name })
// The first amount in the total card is the grand total (the split by priority follows).
const grandTotal = () => within(region('You plan to spend')).getAllByText(/^[₹$]/)[0].textContent
const sectionTotal = (name) => within(region(name)).getByText(`${name} total`).previousSibling.textContent

describe('Cart Compass page', () => {
  it('shows each priority with its total, and the grand total', async () => {
    await renderCartCompass()
    expect(grandTotal()).toBe('₹12,593')
    expect(sectionTotal('High')).toBe('₹5,698')
    expect(sectionTotal('Medium')).toBe('₹4,898')
    expect(sectionTotal('Low')).toBe('₹1,997')
    expect(within(region('You plan to spend')).getByText('6 items to buy')).toBeTruthy()
    // The item needed soonest comes first, with its quantity shown when it's more than one.
    const high = within(region('High')).getAllByRole('listitem')
    expect(high[0].textContent).toMatch(/^Formal shoes for placement interviews.*Need by Wed/)
    expect(within(region('Low')).getByText('2 × ₹349')).toBeTruthy()
    expect(within(region('Low')).getByText('₹698')).toBeTruthy()
  })

  it('adds an item to a priority and updates the totals', async () => {
    await renderCartCompass()
    fireEvent.click(screen.getByRole('button', { name: 'Add to Medium' }))
    const form = within(dialog('Add to Cart Compass'))
    expect(form.getByRole('radio', { name: /Medium/ }).getAttribute('aria-checked')).toBe('true')

    fireEvent.change(form.getByLabelText('Item'), { target: { value: 'Gym shoes' } })
    fireEvent.change(form.getByLabelText('Price (each)'), { target: { value: '2,500' } })
    fireEvent.change(form.getByLabelText('Quantity'), { target: { value: '2' } })
    expect(form.getByText('₹5,000')).toBeTruthy()
    fireEvent.click(form.getByRole('button', { name: 'Add item' }))

    expect(await within(region('Medium')).findByText('Gym shoes')).toBeTruthy()
    expect(sectionTotal('Medium')).toBe('₹9,898')
    expect(grandTotal()).toBe('₹17,593')
    expect(screen.getByText('Added to Cart Compass')).toBeTruthy()
  })

  it('explains what is missing before adding', async () => {
    await renderCartCompass()
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }))
    const form = within(dialog('Add to Cart Compass'))
    fireEvent.click(form.getByRole('button', { name: 'Add item' }))
    expect(await form.findByText('Name the item.')).toBeTruthy()
    expect(form.getByText('Enter a price. Your best guess is fine.')).toBeTruthy()
    expect(form.getByLabelText('Item')).toBe(document.activeElement)
  })

  it('ticks an item as bought: it moves to Bought this week and leaves the totals, until unticked', async () => {
    await renderCartCompass()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark “Winter jacket” as bought' }))

    const recent = await waitFor(() => {
      const card = region('Bought this week')
      expect(within(card).getByText('Winter jacket')).toBeTruthy()
      return card
    })
    expect(within(recent).getByText('Bought 11 Dec 2026')).toBeTruthy()
    expect(within(region('Medium')).queryByText('Winter jacket')).toBeNull()
    expect(sectionTotal('Medium')).toBe('₹1,899')
    expect(grandTotal()).toBe('₹9,594')

    fireEvent.click(within(recent).getByRole('checkbox', { name: 'Put “Winter jacket” back on the list' }))
    expect(await within(region('Medium')).findByText('Winter jacket')).toBeTruthy()
    expect(grandTotal()).toBe('₹12,593')
  })

  it('keeps a bought item on the list for a week, and in Shopped with its date for good', async () => {
    await renderCartCompass()
    const recent = region('Bought this week')
    expect(within(recent).getByText('A4 printer paper')).toBeTruthy()
    expect(within(recent).getByText('Bought 9 Dec 2026')).toBeTruthy()
    // Bought 12 days ago: gone from the list…
    expect(screen.queryByText('Highlighters (pack of 5)')).toBeNull()

    // …but under Shopped, month by month, with the date and what each month cost.
    fireEvent.click(screen.getByRole('radio', { name: 'Shopped · 2' }))
    const november = await waitFor(() => region('November 2026'))
    expect(within(november).getByText('Highlighters (pack of 5)')).toBeTruthy()
    expect(within(november).getByText('Bought 29 Nov 2026')).toBeTruthy()
    expect(within(november).getByText('₹300', { selector: 'span.text-base' })).toBeTruthy()
    expect(within(region('December 2026')).getByText('A4 printer paper')).toBeTruthy()
  })

  it('finds shopped items by name', async () => {
    await renderCartCompass('/shopping?view=shopped')
    expect(screen.getByRole('radio', { name: 'Shopped · 2' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search shopped items' }), { target: { value: 'paper' } })
    expect(screen.queryByText('Highlighters (pack of 5)')).toBeNull()
    expect(screen.getByText('A4 printer paper')).toBeTruthy()

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search shopped items' }), { target: { value: 'sofa' } })
    expect(screen.getByText('No shopped items match “sofa”')).toBeTruthy()
  })

  it('puts a shopped item back on the list', async () => {
    await renderCartCompass('/shopping?view=shopped')
    fireEvent.click(screen.getByRole('button', { name: 'Put “A4 printer paper” back on the list' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: /^December 2026/ })).toBeNull())
    expect(screen.getByText('Back on your list')).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: 'To buy · 7' }))
    expect(await within(region('High')).findByText('A4 printer paper')).toBeTruthy()
    expect(sectionTotal('High')).toBe('₹6,018')
  })

  it('corrects the date an item was bought', async () => {
    await renderCartCompass('/shopping?view=shopped')
    fireEvent.click(screen.getByRole('button', { name: 'Edit “Highlighters (pack of 5)”' }))
    const form = within(dialog('Edit item'))
    expect(form.getByLabelText('Bought on').value).toBe('2026-11-29')
    fireEvent.change(form.getByLabelText('Bought on'), { target: { value: '2026-12-10' } })
    fireEvent.click(form.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(screen.queryByRole('region', { name: /^November 2026/ })).toBeNull())
    expect(within(region('December 2026')).getByText('Highlighters (pack of 5)')).toBeTruthy()
    // Bought yesterday, so it is back under Bought this week too.
    fireEvent.click(screen.getByRole('radio', { name: /^To buy/ }))
    expect(await within(region('Bought this week')).findByText('Highlighters (pack of 5)')).toBeTruthy()
  })

  it('moves an item to another priority', async () => {
    await renderCartCompass()
    fireEvent.click(screen.getByRole('button', { name: 'Edit “Board game for the hostel”' }))
    const form = within(dialog('Edit item'))
    expect(form.queryByLabelText('Bought on')).toBeNull()
    fireEvent.click(form.getByRole('radio', { name: /High/ }))
    fireEvent.click(form.getByRole('button', { name: 'Save changes' }))

    expect(await within(region('High')).findByText('Board game for the hostel')).toBeTruthy()
    expect(sectionTotal('High')).toBe('₹6,997')
    expect(sectionTotal('Low')).toBe('₹698')
    expect(grandTotal()).toBe('₹12,593')
  })

  it('deletes an item after confirming', async () => {
    await renderCartCompass()
    fireEvent.click(screen.getByRole('button', { name: 'Delete “Desk plant”' }))
    fireEvent.click(within(dialog('Delete this item?')).getByRole('button', { name: 'Delete item' }))
    await waitFor(() => expect(within(region('Low')).queryByText('Desk plant')).toBeNull())
    expect(sectionTotal('Low')).toBe('₹1,299')
    expect(screen.getByText('Item deleted')).toBeTruthy()
  })

  it('invites a new user to add their first item', async () => {
    localStorage.setItem('satsops:v1', JSON.stringify(createEmptyData()))
    await renderCartCompass()
    fireEvent.click(screen.getByRole('button', { name: 'Add your first item' }))
    expect(dialog('Add to Cart Compass')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Shopped · 0' }))
    expect(await screen.findByText('Nothing shopped yet')).toBeTruthy()
  })
})

describe('Cart Compass on the dashboard', () => {
  const card = () => screen.getByRole('region', { name: 'Cart Compass' })

  it('shows what the list will cost and what to buy next, ticked off in place', async () => {
    renderApp('/')
    await screen.findByRole('heading', { level: 1 })
    await openDashboardTab('Cart Compass')
    expect(within(card()).getByText('₹12,593')).toBeTruthy()
    expect(within(card()).getByText('₹5,698')).toBeTruthy()
    const next = within(card()).getAllByRole('listitem').filter((item) => item.querySelector('input'))
    expect(next.map((item) => item.querySelector('button, p').textContent)).toEqual([
      'Formal shoes for placement interviews',
      'Laptop charger (65 W)',
      'Winter jacket',
    ])

    fireEvent.click(within(card()).getByRole('checkbox', { name: 'Mark “Formal shoes for placement interviews” as bought' }))
    await waitFor(() => expect(within(card()).getByText('₹9,094')).toBeTruthy())
    expect(within(card()).queryByText('Formal shoes for placement interviews')).toBeNull()
    expect(within(card()).getByText('Noise-cancelling earphones')).toBeTruthy()
  })

  it('adds an item from the card and links to the full list', async () => {
    renderApp('/')
    await screen.findByRole('heading', { level: 1 })
    await openDashboardTab('Cart Compass')
    fireEvent.click(within(card()).getByRole('button', { name: 'Add item' }))
    const form = within(dialog('Add to Cart Compass'))
    fireEvent.change(form.getByLabelText('Item'), { target: { value: 'Umbrella' } })
    fireEvent.change(form.getByLabelText('Price (each)'), { target: { value: '499' } })
    fireEvent.click(form.getByRole('button', { name: 'Add item' }))
    await waitFor(() => expect(within(card()).getByText('₹13,092')).toBeTruthy())

    fireEvent.click(within(card()).getByRole('link', { name: 'Open' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Cart Compass' })).toBeTruthy()
  })
})

describe('currency', () => {
  it('shows amounts in the currency chosen in Settings', async () => {
    const { unmount } = renderApp('/settings')
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    expect(screen.getByLabelText('Currency').value).toBe('INR')
    fireEvent.change(screen.getByLabelText('Currency'), { target: { value: 'USD' } })
    expect(await screen.findByText('Currency changed')).toBeTruthy()
    unmount()

    await renderCartCompass()
    expect(grandTotal()).toBe('$12,593')
  })
})
