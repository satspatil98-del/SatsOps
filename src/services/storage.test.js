import { describe, expect, it } from 'vitest'
import { LAST_ACCOUNT_KEY, readLastAccount, writeLastAccount } from './storage.js'

describe('last account on this device', () => {
  it('is empty until someone signs in', () => {
    expect(readLastAccount()).toBeNull()
  })

  it('keeps only the email and name', () => {
    writeLastAccount({ id: 'acc-priya', email: 'priya@example.com', name: 'Priya Sharma', avatarUrl: 'https://example.com/p.png' })
    expect(JSON.parse(window.localStorage.getItem(LAST_ACCOUNT_KEY))).toEqual({ email: 'priya@example.com', name: 'Priya Sharma' })
    expect(readLastAccount()).toEqual({ email: 'priya@example.com', name: 'Priya Sharma' })
  })

  it('ignores damaged values', () => {
    window.localStorage.setItem(LAST_ACCOUNT_KEY, '{not json')
    expect(readLastAccount()).toBeNull()
    window.localStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify({ name: 'No email' }))
    expect(readLastAccount()).toBeNull()
    window.localStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify({ email: 'priya@example.com', name: 42 }))
    expect(readLastAccount()).toEqual({ email: 'priya@example.com', name: '' })
  })
})
