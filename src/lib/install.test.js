import { describe, expect, it } from 'vitest'
import { getInstallMode, isIosDevice } from './install.js'

const none = { isStandalone: false, wasInstalled: false, canPrompt: false, isIos: false }

describe('getInstallMode', () => {
  it('knows when it is running as the installed app, or was installed from this tab just now', () => {
    expect(getInstallMode({ ...none, isStandalone: true, canPrompt: true, wasInstalled: true })).toBe('app')
    expect(getInstallMode({ ...none, wasInstalled: true, canPrompt: true })).toBe('installed')
  })

  it('offers the browser’s own dialog when there is one', () => {
    expect(getInstallMode({ ...none, canPrompt: true })).toBe('prompt')
  })

  it('explains Add to Home Screen on iPhone and iPad, and the browser menu elsewhere', () => {
    expect(getInstallMode({ ...none, isIos: true })).toBe('ios')
    expect(getInstallMode(none)).toBe('manual')
  })
})

describe('isIosDevice', () => {
  it('knows iPhones and iPads, including iPads that say they are Macs', () => {
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X)' })).toBe(true)
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true)
  })

  it('is false for Android phones, Macs and empty values', () => {
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', platform: 'Linux armv8l', maxTouchPoints: 5 })).toBe(false)
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false)
    expect(isIosDevice()).toBe(false)
  })
})
