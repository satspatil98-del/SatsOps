import { describe, expect, it } from 'vitest'
import { resolveBasename } from './routing.js'

describe('resolveBasename', () => {
  it('uses "/" for a root build', () => {
    expect(resolveBasename('/', '/tasks')).toBe('/')
  })

  it('drops the trailing slash of a sub-path build', () => {
    expect(resolveBasename('/SatsOps/', '/SatsOps/')).toBe('/SatsOps')
    expect(resolveBasename('/SatsOps/', '/SatsOps/timetable')).toBe('/SatsOps')
    expect(resolveBasename('/SatsOps/', '/SatsOps')).toBe('/SatsOps')
  })

  it('follows the case the address was typed in', () => {
    expect(resolveBasename('/SatsOps/', '/satsops/tasks')).toBe('/satsops')
    expect(resolveBasename('/SatsOps/', '/SATSOPS')).toBe('/SATSOPS')
  })

  it('ignores look-alike prefixes', () => {
    expect(resolveBasename('/SatsOps/', '/SatsOpsExtra/tasks')).toBe('/SatsOps')
    expect(resolveBasename('/SatsOps/', '/other')).toBe('/SatsOps')
  })
})
