import { afterEach, beforeEach, vi } from 'vitest'

/**
 * Pin "now" to a fixed local time for the current test file. Only `Date` is
 * faked, so timers and promises behave normally.
 */
export function pinToday(date = new Date(2026, 11, 11, 9, 0)) {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(date)
  })
  afterEach(() => {
    vi.useRealTimers()
  })
}
