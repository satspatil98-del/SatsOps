/**
 * Currencies and money formatting. Amounts are plain numbers in the currency's
 * main unit (rupees, dollars), kept to two decimal places.
 */

export const DEFAULT_CURRENCY = 'INR'

/** Currencies offered in Settings. `locale` sets the digit grouping (₹1,25,000 in India). */
export const CURRENCIES = Object.freeze([
  { code: 'INR', label: 'Indian rupee (₹)', locale: 'en-IN' },
  { code: 'USD', label: 'US dollar ($)', locale: 'en-US' },
  { code: 'EUR', label: 'Euro (€)', locale: 'en-IE' },
  { code: 'GBP', label: 'British pound (£)', locale: 'en-GB' },
  { code: 'AED', label: 'UAE dirham (AED)', locale: 'en-AE' },
  { code: 'SGD', label: 'Singapore dollar (S$)', locale: 'en-SG' },
  { code: 'AUD', label: 'Australian dollar (A$)', locale: 'en-AU' },
  { code: 'CAD', label: 'Canadian dollar (C$)', locale: 'en-CA' },
])

/** The profile's currency, or rupees when none is set (planners from before it could be chosen). */
export function getCurrency(profile) {
  return CURRENCIES.some((currency) => currency.code === profile?.currency) ? profile.currency : DEFAULT_CURRENCY
}

/** The sign shown for a currency in Settings: '₹', 'S$', 'AED'. */
export function currencySymbol(currency) {
  return CURRENCIES.find((option) => option.code === currency)?.label.match(/\(([^)]+)\)$/)?.[1] ?? currency
}

/** Round to whole paise or cents, so 0.1 + 0.2 adds up to 0.3. */
export function roundMoney(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100
}

const formatters = new Map()

/**
 * '₹1,25,000', '₹349.50', '$1,250'. Whole amounts show no decimals.
 * @param {number} amount
 * @param {string} [currency]
 */
export function formatMoney(amount, currency = DEFAULT_CURRENCY) {
  const rounded = roundMoney(amount)
  const hasPaise = !Number.isInteger(rounded)
  const key = `${currency}:${hasPaise}`
  if (!formatters.has(key)) {
    const { locale } = CURRENCIES.find((option) => option.code === currency) ?? CURRENCIES[0]
    formatters.set(
      key,
      new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: hasPaise ? 2 : 0,
        maximumFractionDigits: hasPaise ? 2 : 0,
      }),
    )
  }
  return formatters.get(key).format(rounded)
}
