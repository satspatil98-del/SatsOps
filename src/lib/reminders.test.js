import { describe, expect, it } from 'vitest'
import {
  buildReminders,
  CLASS_REMINDER_DAYS,
  DEFAULT_REMINDER_LEAD,
  formatLead,
  getReminderMode,
  getReminderSettings,
  MAX_REMINDERS,
} from './reminders.js'

// Friday 11 December 2026, 09:00 on this device.
const NOW = new Date(2026, 11, 11, 9, 0)
const at = (day, hours, minutes = 0) => new Date(2026, 11, day, hours, minutes).toISOString()

const event = (overrides) => ({
  id: 'e1',
  title: 'Pre-Placement Talk',
  type: 'event',
  date: '2026-12-11',
  startTime: '10:45',
  endTime: '11:45',
  location: 'Room 312',
  ...overrides,
})

const lecture = (overrides) => ({
  id: 'c1',
  title: 'Corporate Finance',
  category: 'class',
  daysOfWeek: [1, 3, 5],
  startTime: '11:00',
  endTime: '12:00',
  location: 'Hall B',
  validFrom: '2026-12-01',
  validTo: null,
  ...overrides,
})

describe('getReminderSettings', () => {
  it('is off, 30 minutes before and without classes by default', () => {
    expect(getReminderSettings({})).toEqual({ isOn: false, leadMinutes: 30, includeClasses: false })
    expect(getReminderSettings(undefined)).toEqual({ isOn: false, leadMinutes: DEFAULT_REMINDER_LEAD, includeClasses: false })
  })

  it('keeps saved choices and ignores a lead time that is not offered', () => {
    expect(getReminderSettings({ reminders: { isOn: true, leadMinutes: 15, includeClasses: true } })).toEqual({
      isOn: true,
      leadMinutes: 15,
      includeClasses: true,
    })
    expect(getReminderSettings({ reminders: { isOn: 'yes', leadMinutes: 45 } })).toEqual({
      isOn: false,
      leadMinutes: 30,
      includeClasses: false,
    })
  })
})

describe('formatLead', () => {
  it('says minutes or one hour', () => {
    expect(formatLead(10)).toBe('10 minutes before')
    expect(formatLead(30)).toBe('30 minutes before')
    expect(formatLead(60)).toBe('1 hour before')
  })
})

describe('buildReminders', () => {
  it('reminds 30 minutes before an event, with its times and place, opening that day', () => {
    expect(buildReminders({ events: [event()] }, {}, NOW)).toEqual([
      {
        key: 'event:e1@2026-12-11',
        sendAt: at(11, 10, 15),
        startsAt: at(11, 10, 45),
        title: 'Pre-Placement Talk',
        body: '10:45 am – 11:45 am · Room 312',
        url: 'schedule?view=day&date=2026-12-11',
      },
    ])
  })

  it('uses the chosen lead time', () => {
    const [reminder] = buildReminders({ events: [event({ date: '2026-12-14', startTime: '09:00' })] }, { leadMinutes: 60 }, NOW)
    expect(reminder.sendAt).toBe(at(14, 8))
    expect(reminder.startsAt).toBe(at(14, 9))
  })

  it('names exams and leaves out a missing end time or place', () => {
    const exam = event({ id: 'x1', type: 'exam', title: 'Corporate Finance', endTime: null, location: '' })
    expect(buildReminders({ events: [exam] }, {}, NOW)[0].body).toBe('Exam · 10:45 am')
  })

  it('skips all-day events, past days and events that have already started', () => {
    const events = [
      event({ id: 'all-day', startTime: null, endTime: null }),
      event({ id: 'yesterday', date: '2026-12-10' }),
      event({ id: 'started', startTime: '08:30', endTime: '10:00' }),
      event({ id: 'at-nine', startTime: '09:00' }),
      event({ id: 'soon', startTime: '09:10' }),
    ]
    expect(buildReminders({ events }, {}, NOW).map((reminder) => reminder.key)).toEqual(['event:soon@2026-12-11'])
  })

  it('still lists an event that starts sooner than the lead time, so it can be sent at once', () => {
    const [reminder] = buildReminders({ events: [event({ startTime: '09:10' })] }, {}, NOW)
    expect(reminder.sendAt).toBe(at(11, 8, 40))
  })

  it('leaves classes out unless they are switched on', () => {
    expect(buildReminders({ fixedEvents: [lecture()] }, {}, NOW)).toEqual([])
  })

  it('reminds before each class session in the coming weeks, on its own days only', () => {
    const reminders = buildReminders({ fixedEvents: [lecture()] }, { includeClasses: true }, NOW)
    expect(reminders[0]).toEqual({
      key: 'class:c1@2026-12-11',
      sendAt: at(11, 10, 30),
      startsAt: at(11, 11),
      title: 'Corporate Finance',
      body: '11:00 am – 12:00 pm · Hall B',
      url: 'schedule?view=day&date=2026-12-11',
    })
    expect(reminders.slice(1, 4).map((reminder) => reminder.key)).toEqual([
      'class:c1@2026-12-14',
      'class:c1@2026-12-16',
      'class:c1@2026-12-18',
    ])
    // Monday, Wednesday and Friday for 28 days from Friday: 12 sessions.
    expect(reminders).toHaveLength(12)
    expect(reminders.at(-1).key).toBe(`class:c1@2027-01-06`)
    expect(CLASS_REMINDER_DAYS).toBe(28)
  })

  it('follows a class’s first and last day', () => {
    const fixedEvents = [lecture({ id: 'later', validFrom: '2026-12-16' }), lecture({ id: 'ending', validTo: '2026-12-14' })]
    const keys = buildReminders({ fixedEvents }, { includeClasses: true }, NOW).map((reminder) => reminder.key)
    expect(keys.filter((key) => key.startsWith('class:ending'))).toEqual(['class:ending@2026-12-11', 'class:ending@2026-12-14'])
    expect(keys.filter((key) => key.startsWith('class:later'))[0]).toBe('class:later@2026-12-16')
  })

  it('puts the soonest first and keeps at most MAX_REMINDERS', () => {
    const events = Array.from({ length: MAX_REMINDERS + 20 }, (_, index) =>
      event({ id: `e${index}`, date: '2027-01-05', startTime: `${String(10 + (index % 10)).padStart(2, '0')}:00` }),
    )
    events.push(event({ id: 'first', date: '2026-12-12' }))
    const reminders = buildReminders({ events }, {}, NOW)
    expect(reminders).toHaveLength(MAX_REMINDERS)
    expect(reminders[0].key).toBe('event:first@2026-12-12')
    expect(reminders.every((reminder, index) => index === 0 || reminders[index - 1].sendAt <= reminder.sendAt)).toBe(true)
  })

  it('shortens a very long title', () => {
    const [reminder] = buildReminders({ events: [event({ title: 'A'.repeat(200) })] }, {}, NOW)
    expect(reminder.title).toHaveLength(120)
    expect(reminder.title.endsWith('…')).toBe(true)
  })

  it('copes with a planner that has no events or classes', () => {
    expect(buildReminders({}, { includeClasses: true }, NOW)).toEqual([])
    expect(buildReminders(null, {}, NOW)).toEqual([])
  })
})

describe('getReminderMode', () => {
  const ready = { canPush: true, isIos: false, isStandalone: false, permission: 'default', isSubscribed: false }

  it('is off until this device is subscribed with permission', () => {
    expect(getReminderMode(ready)).toBe('off')
    expect(getReminderMode({ ...ready, permission: 'granted' })).toBe('off')
    expect(getReminderMode({ ...ready, permission: 'granted', isSubscribed: true })).toBe('on')
  })

  it('is blocked when notifications were turned off for SatsOps', () => {
    expect(getReminderMode({ ...ready, permission: 'denied', isSubscribed: true })).toBe('blocked')
  })

  it('asks iPhone users to add SatsOps to the Home Screen, and says when a browser cannot', () => {
    expect(getReminderMode({ ...ready, canPush: false, isIos: true })).toBe('home-screen')
    expect(getReminderMode({ ...ready, canPush: false, isIos: true, isStandalone: true })).toBe('unsupported')
    expect(getReminderMode({ ...ready, canPush: false })).toBe('unsupported')
  })
})
