import { describe, expect, it } from 'vitest'
import { isOutdatedAppError } from './appUpdate.js'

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
