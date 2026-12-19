import { describe, expect, it } from 'vitest'
import {
  formatMonth,
  getNeedByStatus,
  groupPurchasesByMonth,
  isRecentPurchase,
  isShoppingView,
  itemCost,
  sortToBuy,
  summariseShopping,
  validateShoppingInput,
} from './shopping.js'

const TODAY = '2026-12-11'
let nextId = 0
const item = (fields) => ({
  id: `item-${++nextId}`,
  title: 'Item',
  price: 100,
  quantity: 1,
  priority: 'medium',
  needBy: null,
  note: '',
  boughtOn: null,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
  ...fields,
})

describe('itemCost', () => {
  it('multiplies price by quantity, to the paisa', () => {
    expect(itemCost(item({ price: 349.5, quantity: 2 }))).toBe(699)
    expect(itemCost(item({ price: 0.1, quantity: 3 }))).toBe(0.3)
    expect(itemCost(item({ price: 250, quantity: undefined }))).toBe(250)
  })
})

describe('summariseShopping', () => {
  const items = [
    item({ title: 'Shoes', priority: 'high', price: 3499 }),
    item({ title: 'Charger', priority: 'high', price: 2199, needBy: '2026-12-14' }),
    item({ title: 'Jacket', priority: 'medium', price: 2999 }),
    item({ title: 'Plants', priority: 'low', price: 349.5, quantity: 2 }),
    item({ title: 'Paper', priority: 'high', price: 320, boughtOn: '2026-12-09' }),
    item({ title: 'Pens', priority: 'low', price: 75, quantity: 2, boughtOn: '2026-12-01' }),
  ]

  it('totals each priority and the whole list, leaving out what is bought', () => {
    const summary = summariseShopping(items, TODAY)
    expect(summary.sections.map(({ key, count, total }) => [key, count, total])).toEqual([
      ['high', 2, 5698],
      ['medium', 1, 2999],
      ['low', 1, 699],
    ])
    expect(summary.count).toBe(4)
    expect(summary.total).toBe(9396)
  })

  it('puts the item needed soonest first in each priority', () => {
    const [high] = summariseShopping(items, TODAY).sections
    expect(high.items.map((entry) => entry.title)).toEqual(['Charger', 'Shoes'])
  })

  it('keeps items bought in the last 7 days as “bought this week”', () => {
    const { recent } = summariseShopping(items, TODAY)
    expect(recent.items.map((entry) => entry.title)).toEqual(['Paper'])
    expect(recent.total).toBe(320)
  })

  it('treats an item with an unknown priority as Medium', () => {
    const summary = summariseShopping([item({ priority: 'urgent', price: 10 })], TODAY)
    expect(summary.sections[1].count).toBe(1)
  })
})

describe('isRecentPurchase', () => {
  it('shows a bought item for 7 days, counting the day it was bought', () => {
    const bought = item({ boughtOn: '2026-12-05' })
    expect(isRecentPurchase(bought, '2026-12-05')).toBe(true)
    expect(isRecentPurchase(bought, '2026-12-11')).toBe(true)
    expect(isRecentPurchase(bought, '2026-12-12')).toBe(false)
    expect(isRecentPurchase(item({}), TODAY)).toBe(false)
  })

  it('counts across the end of a month and a year', () => {
    expect(isRecentPurchase(item({ boughtOn: '2026-12-28' }), '2027-01-03')).toBe(true)
    expect(isRecentPurchase(item({ boughtOn: '2026-12-28' }), '2027-01-04')).toBe(false)
  })
})

describe('getNeedByStatus', () => {
  it('flags items needed within 3 days, or already late', () => {
    expect(getNeedByStatus(item({ needBy: '2026-12-10' }), TODAY)).toBe('overdue')
    expect(getNeedByStatus(item({ needBy: TODAY }), TODAY)).toBe('soon')
    expect(getNeedByStatus(item({ needBy: '2026-12-14' }), TODAY)).toBe('soon')
    expect(getNeedByStatus(item({ needBy: '2026-12-15' }), TODAY)).toBeNull()
    expect(getNeedByStatus(item({}), TODAY)).toBeNull()
    expect(getNeedByStatus(item({ needBy: '2026-12-10', boughtOn: '2026-12-09' }), TODAY)).toBeNull()
  })
})

describe('sortToBuy', () => {
  it('orders by need-by date, then by how long the item has waited', () => {
    const sorted = sortToBuy([
      item({ title: 'New, no date', createdAt: '2026-12-10T00:00:00Z' }),
      item({ title: 'Old, no date', createdAt: '2026-11-01T00:00:00Z' }),
      item({ title: 'Later date', needBy: '2026-12-20' }),
      item({ title: 'Sooner date', needBy: '2026-12-12' }),
    ])
    expect(sorted.map((entry) => entry.title)).toEqual(['Sooner date', 'Later date', 'Old, no date', 'New, no date'])
  })
})

describe('groupPurchasesByMonth', () => {
  const bought = [
    item({ title: 'Pens', price: 75, quantity: 2, boughtOn: '2026-11-28' }),
    item({ title: 'Paper', price: 320, boughtOn: '2026-12-09' }),
    item({ title: 'Lamp', price: 899, boughtOn: '2026-12-02', note: 'For the study desk' }),
    item({ title: 'Not yet' }),
  ]

  it('lists everything bought by month, newest first, with what each month cost', () => {
    const months = groupPurchasesByMonth(bought)
    expect(months.map(({ label, count, total }) => [label, count, total])).toEqual([
      ['December 2026', 2, 1219],
      ['November 2026', 1, 150],
    ])
    expect(months[0].items.map((entry) => entry.title)).toEqual(['Paper', 'Lamp'])
  })

  it('finds items by name or note', () => {
    expect(groupPurchasesByMonth(bought, 'desk')[0].items.map((entry) => entry.title)).toEqual(['Lamp'])
    expect(groupPurchasesByMonth(bought, 'PENS').map((month) => month.key)).toEqual(['2026-11'])
    expect(groupPurchasesByMonth(bought, 'sofa')).toEqual([])
  })

  it('names months in full', () => {
    expect(formatMonth('2027-01')).toBe('January 2027')
  })
})

describe('validateShoppingInput', () => {
  const valid = { title: ' Formal shoes ', price: '3,499', quantity: '1', priority: 'high', needBy: '', note: '' }

  it('cleans up a valid item', () => {
    const result = validateShoppingInput(valid, { today: TODAY })
    expect(result.isValid).toBe(true)
    expect(result.values).toEqual({ title: 'Formal shoes', price: 3499, quantity: 1, priority: 'high', needBy: null, note: '' })
  })

  it('accepts paise, a free item and an empty quantity (1)', () => {
    expect(validateShoppingInput({ ...valid, price: '349.50' }, { today: TODAY }).values.price).toBe(349.5)
    expect(validateShoppingInput({ ...valid, price: '₹ 0' }, { today: TODAY }).values.price).toBe(0)
    expect(validateShoppingInput({ ...valid, quantity: '' }, { today: TODAY }).values.quantity).toBe(1)
  })

  it('explains what is missing or wrong', () => {
    const { errors, isValid } = validateShoppingInput(
      { title: '', price: '', quantity: '0', priority: 'urgent', needBy: '2026-13-45', note: 'x'.repeat(501) },
      { today: TODAY },
    )
    expect(isValid).toBe(false)
    expect(errors).toEqual({
      title: 'Name the item.',
      price: 'Enter a price. Your best guess is fine.',
      quantity: 'Enter a whole number from 1 to 999.',
      priority: 'Choose a priority.',
      needBy: 'Enter a valid date.',
      note: 'Keep the note under 500 characters.',
    })
    expect(validateShoppingInput({ ...valid, price: '-5' }, { today: TODAY }).errors.price).toBe('Enter a price of 0 or more.')
    expect(validateShoppingInput({ ...valid, price: '12.345' }, { today: TODAY }).errors.price).toBe('Use at most two decimal places.')
    expect(validateShoppingInput({ ...valid, price: 'abc' }, { today: TODAY }).errors.price).toBe('Enter a price of 0 or more.')
    expect(validateShoppingInput({ ...valid, quantity: '1.5' }, { today: TODAY }).errors.quantity).toBeTruthy()
  })

  it('checks the bought date only when editing a bought item', () => {
    expect('boughtOn' in validateShoppingInput(valid, { today: TODAY }).values).toBe(false)
    expect(validateShoppingInput({ ...valid, boughtOn: '2026-12-09' }, { today: TODAY }).values.boughtOn).toBe('2026-12-09')
    expect(validateShoppingInput({ ...valid, boughtOn: '' }, { today: TODAY }).errors.boughtOn).toBe('Enter the date you bought it.')
    expect(validateShoppingInput({ ...valid, boughtOn: '2026-12-12' }, { today: TODAY }).errors.boughtOn).toBe('The date can’t be in the future.')
  })
})

describe('isShoppingView', () => {
  it('accepts the two views and nothing else', () => {
    expect(isShoppingView('list')).toBe(true)
    expect(isShoppingView('shopped')).toBe(true)
    expect(isShoppingView('bought')).toBe(false)
    expect(isShoppingView(null)).toBe(false)
  })
})
