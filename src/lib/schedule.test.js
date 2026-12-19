import { describe, expect, it } from 'vitest'
import { buildDayTimeline, getFixedEventsForDate, getTimelineStatus } from './schedule.js'

// 2026-12-11 is a Friday (day 5).
const FRIDAY = '2026-12-11'
const fixedEvents = [
  { id: 'strategy', title: 'Strategy', daysOfWeek: [1, 3, 5], startTime: '09:00', endTime: '10:30', validFrom: '2026-08-01', validTo: null },
  { id: 'lab', title: 'Lab', daysOfWeek: [2, 4], startTime: '14:00', endTime: '16:00', validFrom: null, validTo: null },
  { id: 'old', title: 'Ended course', daysOfWeek: [5], startTime: '12:00', endTime: '13:00', validFrom: null, validTo: '2026-11-30' },
]

describe('schedule helpers', () => {
  it('selects fixed events by weekday and validity window', () => {
    expect(getFixedEventsForDate(fixedEvents, FRIDAY).map((event) => event.id)).toEqual(['strategy'])
  })

  it('shows a class saved without a first day only from the day it was added, not in earlier weeks', () => {
    const gym = { id: 'gym', title: 'Lower body', daysOfWeek: [6], startTime: '18:00', endTime: '20:00', validFrom: null, validTo: null, createdAt: new Date(2026, 11, 7, 20).toISOString() }
    expect(getFixedEventsForDate([gym], '2026-11-28')).toEqual([]) // a Saturday in November
    expect(getFixedEventsForDate([gym], '2026-12-05')).toEqual([]) // the Saturday before it was added
    expect(getFixedEventsForDate([gym], '2026-12-12').map((event) => event.id)).toEqual(['gym'])
  })

  it('merges fixed events and task blocks in time order', () => {
    const tasks = [{ id: 't1', title: 'Write report', priority: 1, category: 'Work', status: 'todo' }]
    const scheduleBlocks = [
      { id: 'b1', date: FRIDAY, kind: 'task', refId: 't1', startTime: '07:30', endTime: '08:30' },
      { id: 'b2', date: '2026-12-12', kind: 'task', refId: 't1', startTime: '07:30', endTime: '08:30' },
    ]
    const timeline = buildDayTimeline({ fixedEvents, scheduleBlocks, tasks, dateKey: FRIDAY })
    expect(timeline.map((item) => [item.kind, item.title])).toEqual([
      ['task', 'Write report'],
      ['fixed', 'Strategy'],
    ])
    expect(timeline[0]).toMatchObject({ priority: 1, isCompleted: false })
  })

  it('classifies items as past, current or upcoming', () => {
    const item = { startTime: '09:00', endTime: '10:00' }
    expect(getTimelineStatus(item, 8 * 60)).toBe('upcoming')
    expect(getTimelineStatus(item, 9 * 60 + 30)).toBe('current')
    expect(getTimelineStatus(item, 10 * 60)).toBe('past')
  })
})

describe('buildDayTimeline with one-off events', () => {
  const events = [
    { id: 'quiz', title: 'Analytics quiz', type: 'exam', date: FRIDAY, startTime: '16:30', endTime: '17:15', location: 'Lab 2' },
    { id: 'talk', title: 'Guest talk', type: 'event', date: FRIDAY, startTime: '23:30', endTime: null },
    { id: 'all-day', title: 'Fest', type: 'event', date: FRIDAY, startTime: null, endTime: null },
    { id: 'other-day', title: 'Other', type: 'exam', date: '2026-12-12', startTime: '10:00', endTime: '11:00' },
  ]
  const timeline = buildDayTimeline({ fixedEvents, scheduleBlocks: [], tasks: [], events, dateKey: FRIDAY })

  it('adds timed events for the day, in order, skipping all-day and other days', () => {
    expect(timeline.map((item) => item.id)).toEqual(['fixed-strategy', 'event-quiz', 'event-talk'])
    expect(timeline[1]).toMatchObject({ kind: 'event', eventType: 'exam', location: 'Lab 2', endTime: '17:15' })
  })

  it('gives events without an end time an hour, capped at midnight', () => {
    expect(timeline[2].endTime).toBe('23:59')
  })

  it('still works when no events are passed', () => {
    expect(buildDayTimeline({ fixedEvents, scheduleBlocks: [], tasks: [], dateKey: FRIDAY })).toHaveLength(1)
  })
})
