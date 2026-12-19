/**
 * Cart Compass: things to buy, sorted into High, Medium and Low priority, with
 * what each priority and the whole list will cost. A ticked item stays on the
 * list as "Bought this week" for 7 days, and is kept for good under Shopped
 * with the date it was bought.
 */
import { diffInDays, LOCALE, parseDateKey, toDateKey } from './dates.js'
import { roundMoney } from './money.js'

export const SHOPPING_PRIORITIES = Object.freeze([
  { key: 'high', label: 'High', hint: 'Buy these first' },
  { key: 'medium', label: 'Medium', hint: 'Next, when you can' },
  { key: 'low', label: 'Low', hint: 'Nice to have' },
])

const PRIORITY_KEYS = SHOPPING_PRIORITIES.map((priority) => priority.key)

/** Days a ticked item stays on the list (the day it was bought counts as the first). */
export const RECENT_PURCHASE_DAYS = 7

/** A need-by date this close (or past) is flagged on the item. */
export const NEED_BY_SOON_DAYS = 3

export const ITEM_NAME_MAX_LENGTH = 120
export const NOTE_MAX_LENGTH = 500
export const MAX_PRICE = 1_000_000_000
export const MAX_QUANTITY = 999

/** The Cart Compass page's two views, kept in the URL (`?view=shopped`). */
export const SHOPPING_VIEWS = Object.freeze(['list', 'shopped'])
export const isShoppingView = (value) => SHOPPING_VIEWS.includes(value)

export const isBought = (item) => Boolean(item.boughtOn)

/** Price × quantity. */
export function itemCost(item) {
  return roundMoney((Number(item.price) || 0) * (Number(item.quantity) || 1))
}

const sumCosts = (items) => roundMoney(items.reduce((total, item) => total + itemCost(item), 0))

/** Buying order within a priority: the soonest need-by date first, then the longest-waiting item. */
export function sortToBuy(items) {
  return [...items].sort(
    (a, b) =>
      (a.needBy ?? '9999-12-31').localeCompare(b.needBy ?? '9999-12-31') || (a.createdAt ?? '').localeCompare(b.createdAt ?? ''),
  )
}

/** Most recently bought first. */
export function sortPurchases(items) {
  return [...items].sort((a, b) => b.boughtOn.localeCompare(a.boughtOn) || (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
}

/** Whether a bought item still shows on the list: for 7 days, counting the day it was bought. */
export function isRecentPurchase(item, today) {
  return isBought(item) && diffInDays(item.boughtOn, today) < RECENT_PURCHASE_DAYS
}

/** 'overdue' when the need-by date has passed, 'soon' within 3 days, otherwise null. */
export function getNeedByStatus(item, today) {
  if (!item.needBy || isBought(item)) return null
  const daysLeft = diffInDays(today, item.needBy)
  if (daysLeft < 0) return 'overdue'
  return daysLeft <= NEED_BY_SOON_DAYS ? 'soon' : null
}

/**
 * The list as it shows in Cart Compass.
 * @returns {{
 *   sections: Array<{ key: string, label: string, hint: string, items: object[], count: number, total: number }>,
 *   count: number, total: number,
 *   recent: { items: object[], count: number, total: number },
 * }}
 */
export function summariseShopping(items, today) {
  const toBuy = items.filter((item) => !isBought(item))
  const sections = SHOPPING_PRIORITIES.map((priority) => {
    const inSection = sortToBuy(toBuy.filter((item) => (PRIORITY_KEYS.includes(item.priority) ? item.priority : 'medium') === priority.key))
    return { ...priority, items: inSection, count: inSection.length, total: sumCosts(inSection) }
  })
  const recent = sortPurchases(items.filter((item) => isRecentPurchase(item, today)))
  return {
    sections,
    count: toBuy.length,
    total: sumCosts(toBuy),
    recent: { items: recent, count: recent.length, total: sumCosts(recent) },
  }
}

/** 'December 2026' for '2026-12'. */
export function formatMonth(monthKey) {
  return parseDateKey(`${monthKey}-01`).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' })
}

/**
 * Everything bought, by month (newest first), with what was spent each month.
 * `query` keeps items whose name or note contains it.
 * @returns {Array<{ key: string, label: string, items: object[], count: number, total: number }>}
 */
export function groupPurchasesByMonth(items, query = '') {
  const needle = query.trim().toLowerCase()
  const bought = sortPurchases(
    items.filter((item) => isBought(item) && (!needle || `${item.title} ${item.note ?? ''}`.toLowerCase().includes(needle))),
  )
  const months = new Map()
  for (const item of bought) {
    const key = item.boughtOn.slice(0, 7)
    if (!months.has(key)) months.set(key, [])
    months.get(key).push(item)
  }
  return [...months].map(([key, monthItems]) => ({
    key,
    label: formatMonth(key),
    items: monthItems,
    count: monthItems.length,
    total: sumCosts(monthItems),
  }))
}

/** A real calendar date (not 31 February). */
const isDateKey = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && toDateKey(parseDateKey(value)) === value

/**
 * Check the item form. `boughtOn` is only checked when it is given (editing a bought item).
 * @param {{ title?: string, price?: string | number, quantity?: string | number, priority?: string, needBy?: string, note?: string, boughtOn?: string }} input
 * @param {{ today: string }} options
 * @returns {{ values: object, errors: Record<string, string>, isValid: boolean }}
 */
export function validateShoppingInput(input, { today }) {
  const priceText = String(input.price ?? '').replace(/[,\s₹$€£]/g, '')
  const quantityText = String(input.quantity ?? '').trim()
  const values = {
    title: (input.title ?? '').trim(),
    price: priceText === '' ? Number.NaN : Number(priceText),
    quantity: quantityText === '' ? 1 : Number(quantityText),
    priority: input.priority,
    needBy: input.needBy || null,
    note: (input.note ?? '').trim(),
  }
  if (input.boughtOn !== undefined) values.boughtOn = input.boughtOn || null

  const errors = {}
  if (!values.title) errors.title = 'Name the item.'
  else if (values.title.length > ITEM_NAME_MAX_LENGTH) errors.title = `Keep the name under ${ITEM_NAME_MAX_LENGTH} characters.`
  if (priceText === '') errors.price = 'Enter a price. Your best guess is fine.'
  else if (!Number.isFinite(values.price) || values.price < 0 || values.price > MAX_PRICE) errors.price = 'Enter a price of 0 or more.'
  else if (!/^\d*(\.\d{0,2})?$/.test(priceText)) errors.price = 'Use at most two decimal places.'
  else values.price = roundMoney(values.price)
  if (!Number.isInteger(values.quantity) || values.quantity < 1 || values.quantity > MAX_QUANTITY) {
    errors.quantity = `Enter a whole number from 1 to ${MAX_QUANTITY}.`
  }
  if (!PRIORITY_KEYS.includes(values.priority)) errors.priority = 'Choose a priority.'
  if (values.needBy && !isDateKey(values.needBy)) errors.needBy = 'Enter a valid date.'
  if (values.note.length > NOTE_MAX_LENGTH) errors.note = `Keep the note under ${NOTE_MAX_LENGTH} characters.`
  if ('boughtOn' in values) {
    if (!values.boughtOn || !isDateKey(values.boughtOn)) errors.boughtOn = 'Enter the date you bought it.'
    else if (values.boughtOn > today) errors.boughtOn = 'The date can’t be in the future.'
  }
  return { values, errors, isValid: Object.keys(errors).length === 0 }
}
