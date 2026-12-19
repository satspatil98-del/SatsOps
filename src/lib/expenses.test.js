import { describe, expect, it } from 'vitest'
import {
  expenseKey,
  getFirstExpenseMonth,
  getTopSpends,
  groupExpensesByDay,
  isMonthKey,
  parseQuickExpense,
  shiftMonth,
  sortExpenses,
  summariseSpending,
  tidyExpenseTitle,
  validateExpenseInput,
} from './expenses.js'

const TODAY = '2026-12-11'

let counter = 0
const expense = (title, amount, spentOn, createdAt) => ({
  id: `e${++counter}`,
  title,
  amount,
  spentOn,
  note: '',
  createdAt: createdAt ?? `${spentOn}T09:00:${String(counter % 60).padStart(2, '0')}.000Z`,
})

const parse = (text) => parseQuickExpense(text, { today: TODAY })

describe('parseQuickExpense', () => {
  it.each([
    ['chai 25', 'Chai', 25],
    ['25 chai', 'Chai', 25],
    ['auto 120 rs', 'Auto', 120],
    ['auto 120rs', 'Auto', 120],
    ['chai ₹25', 'Chai', 25],
    ['₹25 chai', 'Chai', 25],
    ['Rs. 60 samosa', 'Samosa', 60],
    ['rs60 samosa', 'Samosa', 60],
    ['lunch 85.50', 'Lunch', 85.5],
    ['books 1,250', 'Books', 1250],
    ['rent 1,25,000 INR', 'Rent', 125000],
    ['petrol 500/-', 'Petrol', 500],
    ['movie 350 rupees', 'Movie', 350],
    ['  Uber   to   office  240 ', 'Uber to office', 240],
  ])('reads “%s”', (text, title, amount) => {
    expect(parse(text)).toEqual({ values: { title, amount, spentOn: TODAY, note: '' }, error: null })
  })

  it('takes the last number when none is marked as money', () => {
    expect(parse('2 samosa 30').values).toMatchObject({ title: '2 samosa', amount: 30 })
  })

  it('takes the number marked as money over a later one', () => {
    expect(parse('₹40 for 2 samosa').values).toMatchObject({ title: '2 samosa', amount: 40 })
    expect(parse('2 samosa 40 rs for 3 people').values).toMatchObject({ title: '2 samosa for 3 people', amount: 40 })
  })

  it('drops linking words around the name', () => {
    expect(parse('25 for chai').values.title).toBe('Chai')
    expect(parse('paid 120 to auto').values.title).toBe('Auto')
    expect(parse('chai - 25').values.title).toBe('Chai')
    expect(parse('chai: 25').values.title).toBe('Chai')
    expect(parse('- : 25').error).toBe('Add what it was for, like “chai 25”.')
  })

  it('keeps the capitals someone typed', () => {
    expect(parse('iPhone cover 499').values.title).toBe('iPhone cover')
    expect(parse('KFC 320').values.title).toBe('KFC')
  })

  it('says what is missing', () => {
    expect(parse('')).toEqual({ values: null, error: 'Type what you spent on and how much, like “chai 25”.' })
    expect(parse('chai').error).toBe('Add how much it was, like “chai 25”.')
    expect(parse('25').error).toBe('Add what it was for, like “chai 25”.')
    expect(parse('₹ 25').error).toBe('Add what it was for, like “chai 25”.')
    expect(parse('for 25').error).toBe('Add what it was for, like “chai 25”.')
  })

  it('checks the amount and name like the form does', () => {
    expect(parse('chai 0').error).toBe('Enter an amount above 0.')
    expect(parse('chai 25.555').error).toBe('Use at most two decimal places.')
    expect(parse(`${'a'.repeat(81)} 25`).error).toBe('Keep it under 80 characters.')
  })
})

describe('validateExpenseInput', () => {
  const valid = { title: ' chai  with  friends ', amount: '₹1,200.5', spentOn: '2026-12-10', note: ' canteen ' }

  it('cleans up a valid entry', () => {
    expect(validateExpenseInput(valid, { today: TODAY })).toEqual({
      values: { title: 'Chai with friends', amount: 1200.5, spentOn: '2026-12-10', note: 'canteen' },
      errors: {},
      isValid: true,
    })
  })

  it('accepts a number as the amount', () => {
    expect(validateExpenseInput({ ...valid, amount: 25 }, { today: TODAY }).values.amount).toBe(25)
  })

  it('needs a name, an amount above 0 and a real date that has come', () => {
    const { errors } = validateExpenseInput({ title: ' ', amount: '', spentOn: '2026-02-30' }, { today: TODAY })
    expect(errors).toEqual({ title: 'Say what it was for.', amount: 'Enter the amount.', spentOn: 'Enter a valid date.' })
    expect(validateExpenseInput({ ...valid, amount: '-5' }, { today: TODAY }).errors.amount).toBe('Enter an amount above 0.')
    expect(validateExpenseInput({ ...valid, amount: 'abc' }, { today: TODAY }).errors.amount).toBe('Enter an amount above 0.')
    expect(validateExpenseInput({ ...valid, amount: '2000000000' }, { today: TODAY }).errors.amount).toBe('That amount is too large.')
    expect(validateExpenseInput({ ...valid, spentOn: '2026-12-12' }, { today: TODAY }).errors.spentOn).toBe('The date can’t be in the future.')
    expect(validateExpenseInput({ ...valid, spentOn: TODAY }, { today: TODAY }).isValid).toBe(true)
    expect(validateExpenseInput({ ...valid, note: 'x'.repeat(501) }, { today: TODAY }).errors.note).toBe('Keep the note under 500 characters.')
  })
})

describe('names', () => {
  it('groups names whatever the capitals or spaces', () => {
    expect(expenseKey('  Masala   Chai ')).toBe('masala chai')
    expect(expenseKey('masala chai')).toBe(expenseKey('MASALA CHAI'))
  })

  it('capitalises a plain lower-case first word only', () => {
    expect(tidyExpenseTitle('chai')).toBe('Chai')
    expect(tidyExpenseTitle('chai-biscuit')).toBe('Chai-biscuit')
    expect(tidyExpenseTitle('eBay order')).toBe('eBay order')
    expect(tidyExpenseTitle('चाय')).toBe('चाय')
    expect(tidyExpenseTitle('')).toBe('')
  })
})

describe('months', () => {
  it('checks month keys', () => {
    expect(isMonthKey('2026-12')).toBe(true)
    expect(isMonthKey('2026-13')).toBe(false)
    expect(isMonthKey('2026-1')).toBe(false)
    expect(isMonthKey(null)).toBe(false)
  })

  it('moves between months across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(shiftMonth('2026-03', -14)).toBe('2025-01')
  })

  it('finds the month of the oldest entry', () => {
    expect(getFirstExpenseMonth([])).toBeNull()
    expect(getFirstExpenseMonth([expense('a', 1, '2026-12-01'), expense('b', 1, '2026-10-31'), expense('c', 1, '2026-11-15')])).toBe('2026-10')
  })
})

describe('summariseSpending', () => {
  it('adds up today, the last 7 days and this month', () => {
    const expenses = [
      expense('Chai', 25, TODAY),
      expense('Auto', 120.5, TODAY),
      expense('Lunch', 90, '2026-12-05'), // 7th day back: in the week
      expense('Books', 500, '2026-12-04'), // 8th day back: month only
      expense('Rent', 9000, '2026-11-30'), // last month
    ]
    expect(summariseSpending(expenses, TODAY)).toEqual({ today: 145.5, week: 235.5, month: 735.5, monthCount: 4 })
  })

  it('is all zero with no entries', () => {
    expect(summariseSpending([], TODAY)).toEqual({ today: 0, week: 0, month: 0, monthCount: 0 })
  })
})

describe('getTopSpends', () => {
  const expenses = [
    ...Array.from({ length: 30 }, (_, index) => expense(index === 29 ? 'Chai' : 'chai', 25, `2026-11-${String(index + 1).padStart(2, '0')}`)),
    expense('Auto', 120, '2026-12-01'),
    expense('auto ', 130, '2026-12-02'),
    expense('Movie', 250, '2026-12-03'),
  ]

  it('adds up spends by name, biggest first', () => {
    expect(getTopSpends(expenses)).toEqual([
      { key: 'chai', title: 'Chai', total: 750, count: 30, share: 0.75 },
      { key: 'auto', title: 'auto ', total: 250, count: 2, share: 0.25 },
      { key: 'movie', title: 'Movie', total: 250, count: 1, share: 0.25 },
    ].map((spend) => ({ ...spend, share: spend.total / 1250 })))
  })

  it('shows the latest spelling and breaks ties by how often', () => {
    const [chai, auto, movie] = getTopSpends(expenses)
    expect(chai.title).toBe('Chai')
    expect(auto.count).toBeGreaterThan(movie.count)
  })

  it('keeps the top 10', () => {
    const many = Array.from({ length: 12 }, (_, index) => expense(`Thing ${index}`, index + 1, TODAY))
    const top = getTopSpends(many)
    expect(top).toHaveLength(10)
    expect(top[0]).toMatchObject({ title: 'Thing 11', total: 12 })
    expect(getTopSpends(many, 3).map((spend) => spend.total)).toEqual([12, 11, 10])
  })

  it('adds paise without rounding errors', () => {
    expect(getTopSpends([expense('Snack', 0.1, TODAY), expense('snack', 0.2, TODAY)])[0].total).toBe(0.3)
  })

  it('is empty with no entries', () => {
    expect(getTopSpends([])).toEqual([])
  })
})

describe('groupExpensesByDay and sortExpenses', () => {
  const late = expense('Dinner', 300, '2026-12-10', '2026-12-10T20:00:00.000Z')
  const early = expense('Breakfast', 60, '2026-12-10', '2026-12-10T08:00:00.000Z')
  const older = expense('Chai', 25, '2026-12-08')
  const newest = expense('Auto', 80, TODAY)

  it('sorts the newest day first, then the latest added', () => {
    expect(sortExpenses([early, older, late, newest]).map((entry) => entry.title)).toEqual(['Auto', 'Dinner', 'Breakfast', 'Chai'])
  })

  it('groups by day with each day’s total', () => {
    expect(groupExpensesByDay([early, older, late, newest])).toEqual([
      { date: TODAY, items: [newest], total: 80 },
      { date: '2026-12-10', items: [late, early], total: 360 },
      { date: '2026-12-08', items: [older], total: 25 },
    ])
  })
})
