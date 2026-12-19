import { describe, expect, it } from 'vitest'
import { buildDayPlan, getRestOfDay, getTodayProgress, getWeekSummary, minutesUntil } from './dashboard.js'
import { buildDayTimeline } from './schedule.js'
import { getCelestialPosition, getSkyPeriod } from './sky.js'

const TODAY = '2026-12-11' // a Friday

const task = (id, overrides = {}) => ({
  id,
  title: id,
  status: 'todo',
  priority: 3,
  dueDate: TODAY,
  completedAt: null,
  estimatedMinutes: 30,
  category: 'Academics',
  ...overrides,
})
const done = (id, overrides = {}) => task(id, { status: 'done', completedAt: `${TODAY}T08:00:00`, ...overrides })
const block = (taskId, startTime, endTime, date = TODAY) => ({ id: `b-${taskId}-${startTime}`, kind: 'task', refId: taskId, date, startTime, endTime })
const fixed = (id, startTime, endTime) => ({ id, title: id, daysOfWeek: [5], startTime, endTime, category: 'class' })

function plan({ tasks = [], blocks = [], fixedEvents = [], events = [], now = '12:00' }) {
  const [hours, minutes] = now.split(':').map(Number)
  const timeline = buildDayTimeline({ fixedEvents, scheduleBlocks: blocks, tasks, events, dateKey: TODAY })
  return buildDayPlan({ timeline, tasks, today: TODAY, nowMinutes: hours * 60 + minutes })
}

describe('buildDayPlan', () => {
  it('splits the day into earlier, ahead and anytime', () => {
    const result = plan({
      fixedEvents: [fixed('Strategy', '09:00', '10:30'), fixed('Lab', '14:00', '16:00')],
      tasks: [task('slides'), task('call')],
      blocks: [block('slides', '17:00', '18:00')],
    })
    expect(result.earlier.map((entry) => entry.item.title)).toEqual(['Strategy'])
    expect(result.ahead.map((entry) => entry.item.title)).toEqual(['Lab', 'slides'])
    expect(result.anytime.map((entry) => entry.id)).toEqual(['call'])
  })

  it('flags the first upcoming item as next, unless something is on now', () => {
    const tasks = [task('slides')]
    const fixedEvents = [fixed('Lab', '14:00', '16:00')]
    const blocks = [block('slides', '17:00', '18:00')]
    expect(plan({ tasks, fixedEvents, blocks, now: '12:00' }).ahead.map((entry) => entry.isNext)).toEqual([true, false])
    const during = plan({ tasks, fixedEvents, blocks, now: '15:00' })
    expect(during.ahead.map((entry) => [entry.status, entry.isNext])).toEqual([
      ['current', false],
      ['upcoming', false],
    ])
  })

  it('attaches the task to planned blocks still ahead', () => {
    const slides = task('slides', { priority: 1 })
    const { ahead } = plan({ tasks: [slides], blocks: [block('slides', '17:00', '18:00')] })
    expect(ahead[0].task).toBe(slides)
  })

  it('keeps a task whose planned time has passed on the list until it is done', () => {
    const open = plan({ tasks: [task('report', { dueDate: '2026-12-14' })], blocks: [block('report', '08:00', '09:00')] })
    expect(open.anytime.map((entry) => entry.id)).toEqual(['report'])
    expect(open.earlier).toEqual([])

    const finishedToday = plan({ tasks: [done('report', { dueDate: '2026-12-14' })], blocks: [block('report', '08:00', '09:00')] })
    expect(finishedToday.anytime.map((entry) => entry.id)).toEqual(['report'])

    const finishedBefore = plan({
      tasks: [done('report', { dueDate: '2026-12-14', completedAt: '2026-12-09T10:00:00' })],
      blocks: [block('report', '08:00', '09:00')],
    })
    expect(finishedBefore.anytime).toEqual([])
  })

  it('orders open tasks overdue first, then by priority, with done tasks last', () => {
    const tasks = [
      task('low', { priority: 4 }),
      done('urgent-done', { priority: 1, completedAt: `${TODAY}T10:00:00` }),
      done('early-done', { priority: 4, completedAt: `${TODAY}T07:00:00` }),
      task('late', { priority: 3, dueDate: '2026-12-10' }),
      task('high', { priority: 2 }),
    ]
    expect(plan({ tasks }).anytime.map((entry) => entry.id)).toEqual(['late', 'high', 'low', 'early-done', 'urgent-done'])

    // Ticking one moves it down among the done tasks, in the order they were done.
    const ticked = tasks.map((entry) => (entry.id === 'high' ? { ...entry, status: 'done', completedAt: `${TODAY}T11:00:00` } : entry))
    expect(plan({ tasks: ticked }).anytime.map((entry) => entry.id)).toEqual(['late', 'low', 'early-done', 'urgent-done', 'high'])
  })

  it('skips planned tasks that are already done when choosing now and next', () => {
    const tasks = [done('slides'), task('reading')]
    const blocks = [block('slides', '13:00', '14:00'), block('reading', '15:00', '16:00')]
    expect(plan({ tasks, blocks, now: '12:00' }).ahead.map((entry) => entry.isNext)).toEqual([false, true])
    // A done block on now doesn't hide what's next.
    expect(plan({ tasks, blocks, now: '13:30' }).ahead.map((entry) => [entry.status, entry.isNext])).toEqual([
      ['current', false],
      ['upcoming', true],
    ])
  })

  it('leaves out tasks due later and tasks finished on other days', () => {
    const tasks = [task('tomorrow', { dueDate: '2026-12-12' }), done('old', { dueDate: '2026-12-10', completedAt: '2026-12-10T09:00:00' })]
    expect(plan({ tasks }).anytime).toEqual([])
  })

  it('handles an empty day', () => {
    expect(plan({})).toEqual({ earlier: [], ahead: [], anytime: [] })
  })
})

describe('minutesUntil', () => {
  it('counts down to the start and never goes negative', () => {
    expect(minutesUntil({ startTime: '13:00' }, 9 * 60 + 31)).toBe(209)
    expect(minutesUntil({ startTime: '09:00' }, 9 * 60 + 31)).toBe(0)
  })
})

describe('getTodayProgress', () => {
  const habits = [
    { id: 'h1', frequency: 'daily', log: [TODAY] },
    { id: 'h2', frequency: 'daily', log: [] },
    { id: 'h3', frequency: 'weekdays', log: [] },
  ]

  it('combines today’s tasks and habits', () => {
    const tasks = [done('a'), task('b'), task('c'), task('later', { dueDate: '2026-12-20' })]
    expect(getTodayProgress({ tasks, habits, today: TODAY })).toEqual({
      tasksDone: 1,
      tasksTotal: 3,
      habitsDone: 1,
      habitsTotal: 3,
      done: 2,
      total: 6,
      value: 2 / 6,
    })
  })

  it('counts weekday habits only on weekdays', () => {
    expect(getTodayProgress({ tasks: [], habits, today: '2026-12-12' }).habitsTotal).toBe(2)
  })

  it('is zero with nothing to do', () => {
    expect(getTodayProgress({ tasks: [], habits: [], today: TODAY }).value).toBe(0)
  })
})

describe('getWeekSummary', () => {
  const xp = (date, amount) => ({ amount, occurredAt: `${date}T10:00:00` })

  it('sums XP for the last 7 days and compares with the 7 before', () => {
    const xpEvents = [xp('2026-12-11', 50), xp('2026-12-05', 50), xp('2026-12-04', 80), xp('2026-11-30', 20)]
    const summary = getWeekSummary({ xpEvents, tasks: [], habits: [], today: TODAY })
    expect(summary.xpDays).toHaveLength(7)
    expect(summary.xpDays.at(-1)).toEqual({ dateKey: TODAY, xp: 50 })
    expect(summary.xpTotal).toBe(100)
    expect(summary.xpChange).toBe(0)
  })

  it('has no change figure without a previous week', () => {
    expect(getWeekSummary({ xpEvents: [xp(TODAY, 10)], tasks: [], habits: [], today: TODAY }).xpChange).toBeNull()
  })

  it('counts tasks finished this week, habit consistency and the best streak', () => {
    const tasks = [done('a'), done('b', { completedAt: '2026-12-05T09:00:00' }), done('c', { completedAt: '2026-12-04T09:00:00' }), task('d')]
    const habits = [
      { id: 'daily', frequency: 'daily', log: ['2026-12-09', '2026-12-10', '2026-12-11'] },
      { id: 'weekdays', frequency: 'weekdays', log: ['2026-12-07'] },
    ]
    const summary = getWeekSummary({ xpEvents: [], tasks, habits, today: TODAY })
    expect(summary.tasksDone).toBe(2)
    // 7 daily + 5 weekday check-ins were due; 4 were done.
    expect(summary.habitRate).toBeCloseTo(4 / 12)
    expect(summary.bestStreak).toBe(3)
  })

  it('finds the best day and counts the days that earned XP', () => {
    const xpEvents = [xp('2026-12-11', 50), xp('2026-12-09', 80), xp('2026-12-09', 20), xp('2026-12-01', 500)]
    const summary = getWeekSummary({ xpEvents, tasks: [], habits: [], today: TODAY })
    expect(summary.bestDay).toEqual({ dateKey: '2026-12-09', xp: 100 })
    expect(summary.activeDays).toBe(2)
  })

  it('has no best day in a week without XP', () => {
    const summary = getWeekSummary({ xpEvents: [], tasks: [], habits: [], today: TODAY })
    expect(summary.bestDay).toBeNull()
    expect(summary.activeDays).toBe(0)
  })

  it('has no habit rate or streak without habits', () => {
    const summary = getWeekSummary({ xpEvents: [], tasks: [], habits: [], today: TODAY })
    expect(summary.habitRate).toBeNull()
    expect(summary.bestStreak).toBe(0)
  })
})

describe('getRestOfDay', () => {
  const timeline = [
    { kind: 'fixed', startTime: '09:00', endTime: '10:30' },
    { kind: 'task', startTime: '13:00', endTime: '14:00' },
    { kind: 'event', startTime: '16:00', endTime: '17:00' },
  ]
  const day = { dayStart: '07:00', dayEnd: '18:00' }

  it('counts classes and events not over yet, and the free time left around everything', () => {
    // 10:00: the class runs until 10:30. Free: 10:40–12:50, 14:10–15:50 and 17:10–18:00.
    expect(getRestOfDay({ timeline, nowMinutes: 600, ...day })).toEqual({ commitmentsLeft: 2, freeMinutes: 130 + 100 + 50 })
  })

  it('leaves out what is over and time already gone', () => {
    expect(getRestOfDay({ timeline, nowMinutes: 17 * 60 + 30, ...day })).toEqual({ commitmentsLeft: 0, freeMinutes: 30 })
    expect(getRestOfDay({ timeline, nowMinutes: 18 * 60 + 30, ...day })).toEqual({ commitmentsLeft: 0, freeMinutes: 0 })
  })
})

describe('getSkyPeriod', () => {
  const at = (hours, minutes = 0) => new Date(2026, 11, 11, hours, minutes)

  it.each([
    [at(4, 59), 'night'],
    [at(5), 'dawn'],
    [at(8, 59), 'dawn'],
    [at(9), 'day'],
    [at(15, 59), 'day'],
    [at(16), 'dusk'],
    [at(18, 59), 'dusk'],
    [at(19), 'night'],
    [at(23, 30), 'night'],
  ])('%s is %s', (date, period) => {
    expect(getSkyPeriod(date)).toBe(period)
  })
})

describe('getCelestialPosition', () => {
  const at = (hours, minutes = 0) => getCelestialPosition(new Date(2026, 11, 11, hours, minutes))

  it('puts the sun low on the left at sunrise, highest at midday and low on the right at sunset', () => {
    expect(at(6)).toEqual({ body: 'sun', x: 30, y: 76 })
    expect(at(12, 15)).toEqual({ body: 'sun', x: 62, y: 16 })
    expect(at(18, 29).body).toBe('sun')
    expect(at(18, 29).x).toBeGreaterThan(93)
  })

  it('shows the moon from sunset to sunrise, highest around half past midnight', () => {
    expect(at(18, 30)).toEqual({ body: 'moon', x: 30, y: 76 })
    expect(at(0, 15)).toEqual({ body: 'moon', x: 62, y: 16 })
    expect(at(5, 59).body).toBe('moon')
  })
})
