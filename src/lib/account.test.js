import { describe, expect, it } from 'vitest'
import {
  describeSignInError,
  fromProfileRow,
  getFirstName,
  getOnboardingDefaults,
  getReturningStart,
  OCCUPATION_LABELS,
  toAccount,
  toProfileRow,
  validateOnboardingInput,
} from './account.js'

const googleUser = {
  id: 'user-1',
  email: 'priya@example.com',
  user_metadata: { full_name: ' Priya Sharma ', avatar_url: 'https://example.com/p.png' },
}

const validInput = {
  name: 'Priya Sharma',
  occupationType: 'student',
  occupationLabel: 'MBA, Year 1',
  dayStart: '07:00',
  dayEnd: '23:00',
  start: 'fresh',
}

describe('toAccount', () => {
  it('maps a Supabase user from Google', () => {
    expect(toAccount(googleUser)).toEqual({
      id: 'user-1',
      email: 'priya@example.com',
      name: 'Priya Sharma',
      avatarUrl: 'https://example.com/p.png',
    })
  })

  it('falls back to `name` and `picture`, and handles missing metadata', () => {
    expect(toAccount({ id: 'u', user_metadata: { name: 'Arjun', picture: 'pic' } })).toMatchObject({
      name: 'Arjun',
      avatarUrl: 'pic',
      email: '',
    })
    expect(toAccount({ id: 'u' })).toMatchObject({ name: '', avatarUrl: null })
  })

  it('is null when signed out', () => {
    expect(toAccount(null)).toBeNull()
    expect(toAccount(undefined)).toBeNull()
  })
})

describe('getFirstName', () => {
  it('uses the first word of the name, or the email before the @', () => {
    expect(getFirstName({ name: 'Priya  Sharma', email: 'x@y.z' })).toBe('Priya')
    expect(getFirstName({ name: '', email: 'arjun.k@example.com' })).toBe('arjun.k')
    expect(getFirstName(null)).toBe('')
  })
})

describe('getOnboardingDefaults', () => {
  it('starts from the Google name with sensible day hours', () => {
    expect(getOnboardingDefaults(toAccount(googleUser), null)).toEqual({
      name: 'Priya Sharma',
      occupationType: 'student',
      occupationLabel: '',
      dayStart: '07:00',
      dayEnd: '23:00',
    })
  })

  it('prefers details saved from another device', () => {
    const saved = { name: 'Priya S', occupationType: 'professional', occupationLabel: 'Analyst', dayStart: '06:30', dayEnd: '22:00' }
    expect(getOnboardingDefaults(toAccount(googleUser), saved)).toEqual(saved)
  })
})

describe('validateOnboardingInput', () => {
  it('accepts a complete form and tidies spacing', () => {
    const result = validateOnboardingInput({ ...validInput, name: '  Priya   Sharma ', occupationLabel: ' MBA,  Year 1 ' })
    expect(result.isValid).toBe(true)
    expect(result.values).toMatchObject({ name: 'Priya Sharma', occupationLabel: 'MBA, Year 1' })
  })

  it('needs a name of at most 60 characters', () => {
    expect(validateOnboardingInput({ ...validInput, name: '   ' }).errors.name).toBe('Enter your name.')
    expect(validateOnboardingInput({ ...validInput, name: 'a'.repeat(61) }).errors.name).toMatch(/under 60/)
  })

  it('limits the course or role', () => {
    expect(validateOnboardingInput({ ...validInput, occupationLabel: 'b'.repeat(61) }).errors.occupationLabel).toMatch(/under 60/)
  })

  it('needs valid times, with the day ending after it starts', () => {
    expect(validateOnboardingInput({ ...validInput, dayStart: '' }).errors.dayStart).toBe('Enter a time.')
    expect(validateOnboardingInput({ ...validInput, dayEnd: '25:00' }).errors.dayEnd).toBe('Enter a time.')
    expect(validateOnboardingInput({ ...validInput, dayStart: '22:00', dayEnd: '07:00' }).errors.dayEnd).toBe(
      'Your day should end after it starts.',
    )
  })

  it('needs a way to start; keeping device data only when there is some', () => {
    expect(validateOnboardingInput({ ...validInput, start: '' }).errors.start).toBe('Choose how to start.')
    expect(validateOnboardingInput({ ...validInput, start: 'device' }).errors.start).toBe('Choose how to start.')
    expect(validateOnboardingInput({ ...validInput, start: 'device' }, { canKeepDeviceData: true }).isValid).toBe(true)
    expect(validateOnboardingInput({ ...validInput, start: 'sample' }).isValid).toBe(true)
  })

  it('treats an unknown occupation as Other', () => {
    expect(validateOnboardingInput({ ...validInput, occupationType: 'astronaut' }).values.occupationType).toBe('other')
    expect(OCCUPATION_LABELS.other).toBe('Other')
  })
})

describe('profile rows', () => {
  it('round-trips the form through the profiles table', () => {
    const now = new Date('2026-12-12T10:00:00Z')
    const row = toProfileRow(toAccount(googleUser), { ...validInput, occupationLabel: '' }, { timezone: 'Asia/Kolkata', now })
    expect(row).toEqual({
      id: 'user-1',
      email: 'priya@example.com',
      name: 'Priya Sharma',
      avatar_url: 'https://example.com/p.png',
      occupation_type: 'student',
      occupation_label: null,
      day_start: '07:00',
      day_end: '23:00',
      timezone: 'Asia/Kolkata',
      start_mode: 'fresh',
      updated_at: '2026-12-12T10:00:00.000Z',
      last_seen_at: '2026-12-12T10:00:00.000Z',
    })
    expect(fromProfileRow(row)).toEqual({
      name: 'Priya Sharma',
      occupationType: 'student',
      occupationLabel: '',
      dayStart: '07:00',
      dayEnd: '23:00',
      startMode: 'fresh',
    })
    expect(fromProfileRow(null)).toBeNull()
  })

  it('ignores an unknown start mode', () => {
    expect(fromProfileRow({ name: 'Priya', start_mode: 'cloud' }).startMode).toBeNull()
    expect(fromProfileRow({ name: 'Priya' }).startMode).toBeNull()
  })
})

describe('getReturningStart', () => {
  it('keeps the planner already in this browser', () => {
    expect(getReturningStart({ startMode: 'sample' }, { hasDevicePlanner: true })).toBe('device')
  })

  it('brings back the sample week for someone who started with it', () => {
    expect(getReturningStart({ startMode: 'sample' })).toBe('sample')
  })

  it('starts empty otherwise, even if they first kept another device’s planner', () => {
    expect(getReturningStart({ startMode: 'fresh' })).toBe('fresh')
    expect(getReturningStart({ startMode: 'device' })).toBe('fresh')
    expect(getReturningStart({ startMode: null }, { hasDevicePlanner: false })).toBe('fresh')
  })
})

describe('describeSignInError', () => {
  it('explains common failures in plain words', () => {
    expect(describeSignInError(null)).toBeNull()
    expect(describeSignInError({ message: 'access_denied' })).toMatch(/cancelled/)
    expect(describeSignInError({ message: 'Failed to fetch' })).toMatch(/connection/)
    expect(describeSignInError({ message: 'Unsupported provider: provider is not enabled' })).toMatch(/isn’t set up/)
    expect(describeSignInError({ message: 'Something odd' })).toBe('We couldn’t sign you in: Something odd')
    expect(describeSignInError({})).toBe('We couldn’t sign you in. Please try again.')
  })
})
