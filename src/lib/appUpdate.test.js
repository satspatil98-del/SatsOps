import { describe, expect, it } from 'vitest'
import { isNewerBuild, isOutdatedAppError, shouldReloadForUpdate } from './appUpdate.js'

describe('isOutdatedAppError', () => {
  it('recognises a code file that has gone, in every browser', () => {
    expect(
      isOutdatedAppError(
        new TypeError('Failed to fetch dynamically imported module: https://example.github.io/SatsOps/assets/src-CGePjifg.js'),
      ),
    ).toBe(true)
    expect(isOutdatedAppError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isOutdatedAppError(new TypeError('error loading dynamically imported module: https://x/assets/pdf-1.js'))).toBe(true)
    expect(isOutdatedAppError(new Error('Unable to preload CSS for /assets/index-2.css'))).toBe(true)
    expect(isOutdatedAppError('Failed to fetch dynamically imported module: /assets/a.js')).toBe(true)
  })

  it('leaves other failures alone', () => {
    expect(isOutdatedAppError(new Error('The worker crashed.'))).toBe(false)
    expect(isOutdatedAppError(new TypeError('Failed to fetch'))).toBe(false)
    expect(isOutdatedAppError(null)).toBe(false)
    expect(isOutdatedAppError({ message: 42 })).toBe(false)
  })
})

describe('isNewerBuild', () => {
  it('is true only when the live build is another real build', () => {
    expect(isNewerBuild('8b26155aaa', 'c0ffee1bbb')).toBe(true)
    expect(isNewerBuild('8b26155aaa', '8b26155aaa')).toBe(false)
    expect(isNewerBuild('8b26155aaa', null)).toBe(false) // couldn't check (offline)
    expect(isNewerBuild('dev', 'c0ffee1bbb')).toBe(false) // running locally
    expect(isNewerBuild('8b26155aaa', 'dev')).toBe(false)
  })
})

describe('shouldReloadForUpdate', () => {
  const safe = { hasOpenDialog: false, alreadyTried: false }

  it('reloads when the app is opened or brought back, another page is opened, or the app goes out of sight', () => {
    expect(shouldReloadForUpdate({ moment: 'opened', ...safe })).toBe(true)
    expect(shouldReloadForUpdate({ moment: 'returned', ...safe })).toBe(true)
    expect(shouldReloadForUpdate({ moment: 'navigated', ...safe })).toBe(true)
    expect(shouldReloadForUpdate({ moment: 'hidden', ...safe })).toBe(true)
  })

  it('never while a form is open, never in the middle of using a page, and only once per version', () => {
    expect(shouldReloadForUpdate({ moment: 'hidden', hasOpenDialog: true, alreadyTried: false })).toBe(false)
    expect(shouldReloadForUpdate({ moment: 'opened', hasOpenDialog: true, alreadyTried: false })).toBe(false)
    expect(shouldReloadForUpdate({ moment: 'in-use', ...safe })).toBe(false)
    expect(shouldReloadForUpdate({ moment: 'navigated', hasOpenDialog: false, alreadyTried: true })).toBe(false)
  })
})
