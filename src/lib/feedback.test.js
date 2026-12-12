import { describe, expect, it } from 'vitest'
import { FEEDBACK_MAX_LENGTH, getDeviceType, toFeedbackRow, validateFeedbackInput } from './feedback.js'

describe('validateFeedbackInput', () => {
  it('needs a rating from 1 to 5; the comment is optional', () => {
    expect(validateFeedbackInput({ rating: 0, message: 'Nice' }).errors.rating).toBe('Choose a rating.')
    expect(validateFeedbackInput({ rating: 6 }).errors.rating).toBe('Choose a rating.')
    expect(validateFeedbackInput({ rating: 4 }).isValid).toBe(true)
    expect(validateFeedbackInput({ rating: '5', message: '  Love the calendar  ' }).values).toEqual({
      rating: 5,
      message: 'Love the calendar',
    })
  })

  it('limits the comment length', () => {
    const result = validateFeedbackInput({ rating: 3, message: 'x'.repeat(FEEDBACK_MAX_LENGTH + 1) })
    expect(result.errors.message).toMatch(/under 2000 characters \(now 2001\)/)
  })
})

describe('getDeviceType', () => {
  it('follows the md and lg breakpoints', () => {
    expect(getDeviceType(390)).toBe('phone')
    expect(getDeviceType(767)).toBe('phone')
    expect(getDeviceType(768)).toBe('tablet')
    expect(getDeviceType(1023)).toBe('tablet')
    expect(getDeviceType(1024)).toBe('desktop')
  })
})

describe('toFeedbackRow', () => {
  it('stores empty values as null', () => {
    expect(toFeedbackRow({ rating: 4, message: '' }, { page: '/tasks', device: 'phone', appVersion: 'abc1234' })).toEqual({
      rating: 4,
      message: null,
      page: '/tasks',
      device: 'phone',
      app_version: 'abc1234',
    })
    expect(toFeedbackRow({ rating: 2, message: 'Hi' }, {})).toMatchObject({ page: null, device: null, app_version: null })
  })
})
