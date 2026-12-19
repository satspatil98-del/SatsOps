/**
 * Burn Rate: a spending diary. Each entry is what the money went on (as typed),
 * the amount and the day it was spent. Entries with the same name, whatever the
 * capitals or spaces, add up together, so "Chai" and "chai " are one line in the
 * Top 10. Totals are always worked out here, never stored.
 */
import { addDays, isDateKey, parseDateKey, toDateKey } from './dates.js'
import { roundMoney } from './money.js'

export const EXPENSE_TITLE_MAX_LENGTH = 80
export const EXPENSE_NOTE_MAX_LENGTH = 500
export const MAX_EXPENSE_AMOUNT = 1_000_000_000

/** How many spends the Top 10 shows. */
export const TOP_SPENDS_LIMIT = 10

/** What the quick-add box shows as an example. */
export const QUICK_EXPENSE_EXAMPLE = 'chai 25'

// ------------------------------------------------------------------ names and totals

/** The name entries are grouped by: lower case, single spaces. */
export function expenseKey(title) {
  return String(title ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Single spaces, and a capital first letter when the first word is plain lower case ("chai" → "Chai", "iPhone" stays). */
export function tidyExpenseTitle(title) {
  const tidy = String(title ?? '').trim().replace(/\s+/g, ' ')
  return /^[a-z][^A-Z\s]*(\s|$)/.test(tidy) ? tidy[0].toUpperCase() + tidy.slice(1) : tidy
}

export function sumExpenses(expenses) {
  return roundMoney(expenses.reduce((total, expense) => total + (Number(expense.amount) || 0), 0))
}

/** Newest first: the latest day, then the latest added on that day. */
export function sortExpenses(expenses) {
  return [...expenses].sort((a, b) => b.spentOn.localeCompare(a.spentOn) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
}

// ------------------------------------------------------------------ months

/** Whether `value` is a month key such as '2026-12'. */
export function isMonthKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}$/.test(value) && isDateKey(`${value}-01`)
}

export const toMonthKey = (dateKey) => dateKey.slice(0, 7)

/** The month key `months` away ('2026-12' + 1 → '2027-01'). */
export function shiftMonth(monthKey, months) {
  const date = parseDateKey(`${monthKey}-01`)
  date.setMonth(date.getMonth() + months)
  return toMonthKey(toDateKey(date))
}

export const isInMonth = (expense, monthKey) => expense.spentOn.startsWith(`${monthKey}-`)

/** The month of the oldest entry, or null when there are none. */
export function getFirstExpenseMonth(expenses) {
  if (expenses.length === 0) return null
  return toMonthKey(expenses.reduce((oldest, expense) => (expense.spentOn < oldest ? expense.spentOn : oldest), expenses[0].spentOn))
}

// ------------------------------------------------------------------ summaries

/**
 * What was spent today, in the last 7 days (today included) and this calendar month.
 * @returns {{ today: number, week: number, month: number, monthCount: number }}
 */
export function summariseSpending(expenses, today) {
  const weekStart = addDays(today, -6)
  const month = toMonthKey(today)
  const thisMonth = expenses.filter((expense) => isInMonth(expense, month))
  return {
    today: sumExpenses(expenses.filter((expense) => expense.spentOn === today)),
    week: sumExpenses(expenses.filter((expense) => expense.spentOn >= weekStart && expense.spentOn <= today)),
    month: sumExpenses(thisMonth),
    monthCount: thisMonth.length,
  }
}

/**
 * The biggest spends: entries added up by name, largest total first (then the
 * most often, then A to Z). Each shows the name as it was last typed.
 * `share` is the part of all the spending given (0–1).
 * @returns {Array<{ key: string, title: string, total: number, count: number, share: number }>}
 */
export function getTopSpends(expenses, limit = TOP_SPENDS_LIMIT) {
  const groups = new Map()
  for (const expense of sortExpenses(expenses)) {
    const key = expenseKey(expense.title)
    const group = groups.get(key) ?? { key, title: expense.title, total: 0, count: 0 }
    group.total += Number(expense.amount) || 0
    group.count += 1
    groups.set(key, group)
  }
  const overall = sumExpenses(expenses)
  return [...groups.values()]
    .map((group) => ({ ...group, total: roundMoney(group.total), share: overall > 0 ? group.total / overall : 0 }))
    .sort((a, b) => b.total - a.total || b.count - a.count || a.title.localeCompare(b.title))
    .slice(0, limit)
}

/**
 * Entries by day, newest day first, with each day's total.
 * @returns {Array<{ date: string, items: object[], total: number }>}
 */
export function groupExpensesByDay(expenses) {
  const days = new Map()
  for (const expense of sortExpenses(expenses)) {
    if (!days.has(expense.spentOn)) days.set(expense.spentOn, [])
    days.get(expense.spentOn).push(expense)
  }
  return [...days].map(([date, items]) => ({ date, items, total: sumExpenses(items) }))
}

// ------------------------------------------------------------------ input

/**
 * Check the entry form.
 * @param {{ title?: string, amount?: string | number, spentOn?: string, note?: string }} input
 * @param {{ today: string }} options
 * @returns {{ values: { title: string, amount: number, spentOn: string, note: string }, errors: Record<string, string>, isValid: boolean }}
 */
export function validateExpenseInput(input, { today }) {
  const amountText = String(input.amount ?? '').replace(/[,\s₹$€£]/g, '')
  const values = {
    title: tidyExpenseTitle(input.title),
    amount: amountText === '' ? Number.NaN : Number(amountText),
    spentOn: input.spentOn ?? '',
    note: (input.note ?? '').trim(),
  }

  const errors = {}
  if (!values.title) errors.title = 'Say what it was for.'
  else if (values.title.length > EXPENSE_TITLE_MAX_LENGTH) errors.title = `Keep it under ${EXPENSE_TITLE_MAX_LENGTH} characters.`
  if (amountText === '') errors.amount = 'Enter the amount.'
  else if (!Number.isFinite(values.amount) || values.amount <= 0) errors.amount = 'Enter an amount above 0.'
  else if (values.amount > MAX_EXPENSE_AMOUNT) errors.amount = 'That amount is too large.'
  else if (!/^\d*(\.\d{0,2})?$/.test(amountText)) errors.amount = 'Use at most two decimal places.'
  else values.amount = roundMoney(values.amount)
  if (!isDateKey(values.spentOn)) errors.spentOn = 'Enter a valid date.'
  else if (values.spentOn > today) errors.spentOn = 'The date can’t be in the future.'
  if (values.note.length > EXPENSE_NOTE_MAX_LENGTH) errors.note = `Keep the note under ${EXPENSE_NOTE_MAX_LENGTH} characters.`
  return { values, errors, isValid: Object.keys(errors).length === 0 }
}

/** Words that mark a number as the amount, just before it ("₹ 25", "rs 25") or just after ("25 rs", "25/-"). */
const CURRENCY_BEFORE = new Set(['₹', '$', '€', '£', 'rs', 'rs.', 'inr'])
const CURRENCY_AFTER = new Set(['₹', 'rs', 'rs.', 'rupee', 'rupees', 'inr', '/-', 'bucks'])
/** Linking words trimmed from either end of the name ("25 for chai", "paid 120 to auto"). */
const FILLER_WORDS = new Set(['spent', 'paid', 'for', 'on', 'to', 'at', '-', '–', '—', ':', '@', '=', '+'])
const NUMBER = /^\d+(?:,\d+)*(?:\.\d+)?$/

const lower = (token) => token?.toLowerCase()

/**
 * Read a quick entry such as "chai 25", "25 chai", "auto 120 rs" or "lunch ₹85.50",
 * spent `today`. A number marked with ₹, rs, $ and the like is the amount;
 * otherwise the last number is ("2 samosa 30" is ₹30 of "2 samosa").
 * @returns {{ values: { title: string, amount: number, spentOn: string, note: string } | null, error: string | null }}
 */
export function parseQuickExpense(text, { today }) {
  const tokens = String(text ?? '')
    .replace(/([₹$€£])/g, ' $1 ')
    .replace(/(\d)(\/-)/g, '$1 $2')
    .replace(/(\d)(rs\.?|inr|rupees?)\b/gi, '$1 $2')
    .replace(/\b(rs\.?|inr)(\d)/gi, '$1 $2')
    .split(/\s+/)
    .filter(Boolean)
  if (tokens.length === 0) return { values: null, error: `Type what you spent on and how much, like “${QUICK_EXPENSE_EXAMPLE}”.` }

  const numbers = tokens.flatMap((token, index) => (NUMBER.test(token) ? [index] : []))
  if (numbers.length === 0) return { values: null, error: `Add how much it was, like “${QUICK_EXPENSE_EXAMPLE}”.` }
  const isMarked = (index) => CURRENCY_BEFORE.has(lower(tokens[index - 1])) || CURRENCY_AFTER.has(lower(tokens[index + 1]))
  const amountIndex = numbers.filter(isMarked).at(-1) ?? numbers.at(-1)

  const used = new Set([amountIndex])
  if (CURRENCY_BEFORE.has(lower(tokens[amountIndex - 1]))) used.add(amountIndex - 1)
  if (CURRENCY_AFTER.has(lower(tokens[amountIndex + 1]))) used.add(amountIndex + 1)
  const words = tokens.filter((_, index) => !used.has(index))
  while (words.length && FILLER_WORDS.has(lower(words[0]))) words.shift()
  while (words.length && FILLER_WORDS.has(lower(words.at(-1)))) words.pop()
  const title = words.join(' ').replace(/^[-–—:@=+,\s]+|[-–—:@=+,\s]+$/g, '')
  if (!title) return { values: null, error: `Add what it was for, like “${QUICK_EXPENSE_EXAMPLE}”.` }

  const { values, errors, isValid } = validateExpenseInput(
    { title, amount: tokens[amountIndex], spentOn: today, note: '' },
    { today },
  )
  return isValid ? { values, error: null } : { values: null, error: errors.title ?? errors.amount ?? errors.spentOn }
}
