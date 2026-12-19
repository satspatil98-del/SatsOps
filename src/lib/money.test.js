import { describe, expect, it } from 'vitest'
import { CURRENCIES, currencySymbol, DEFAULT_CURRENCY, formatMoney, getCurrency, roundMoney } from './money.js'

describe('money', () => {
  it('names each currency’s sign', () => {
    expect(currencySymbol('INR')).toBe('₹')
    expect(currencySymbol('SGD')).toBe('S$')
    expect(currencySymbol('AED')).toBe('AED')
    expect(currencySymbol('XYZ')).toBe('XYZ')
  })

  it('formats rupees with Indian digit grouping, and no paise for whole amounts', () => {
    expect(formatMoney(125000)).toBe('₹1,25,000')
    expect(formatMoney(349.5)).toBe('₹349.50')
    expect(formatMoney(0)).toBe('₹0')
    expect(formatMoney(10_00_00_000, 'INR')).toBe('₹10,00,00,000')
  })

  it('formats other currencies in their own style', () => {
    expect(formatMoney(125000, 'USD')).toBe('$125,000')
    expect(formatMoney(9.99, 'GBP')).toBe('£9.99')
  })

  it('rounds to two places without floating-point dust', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3)
    expect(roundMoney(1.005)).toBe(1.01)
    expect(formatMoney(0.1 + 0.2)).toBe('₹0.30')
  })

  it('uses rupees unless the profile chose another known currency', () => {
    expect(DEFAULT_CURRENCY).toBe('INR')
    expect(getCurrency(undefined)).toBe('INR')
    expect(getCurrency({})).toBe('INR')
    expect(getCurrency({ currency: 'XYZ' })).toBe('INR')
    expect(getCurrency({ currency: 'USD' })).toBe('USD')
    expect(new Set(CURRENCIES.map((currency) => currency.code)).size).toBe(CURRENCIES.length)
  })
})
