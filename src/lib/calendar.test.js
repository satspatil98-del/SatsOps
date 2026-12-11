import { describe, expect, it } from 'vitest'
import {
  addMonths,
  describeMarkers,
  describeTimelineItem,
  findFreeSlots,
  formatDayLabel,
  formatDaySummary,
  formatHourLabel,
  formatRangeLabel,
  getDayAgenda,
  getDayMarkers,
  getHourRange,
  getItemKindLabel,
  getMonthGrid,
  getNextExam,
  getWeekDates,
  getWeekStart,
  isCalendarView,
  isValidDateKey,
  layoutLanes,
  mergeWithFreeTime,
  shiftDate,
  summarizeDay,
} from './calendar.js'

// Friday 11 December 2026
const TODAY = '2026-12-11'
const timed = (id, startTime, endTime, extra = {}) => ({ id, title: id, startTime, endTime, kind: 'fixed', ...extra })

describe('date ranges', () => {
  it('starts weeks on Monday, including from a Sunday', () => {
    expect(getWeekStart(TODAY)).toBe('2026-12-07')
    expect(getWeekStart('2026-12-13')).toBe('2026-12-07')
    expect(getWeekStart('2026-12-07')).toBe('2026-12-07')
    expect(getWeekDates('2026-12-31')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
  })

  it('builds a month grid of whole weeks', () => {
    const grid = getMonthGrid(TODAY)
    expect(grid).toHaveLength(35)
    expect(grid[0]).toEqual({ dateKey: '2026-11-30', isCurrentMonth: false })
    expect(grid[1]).toEqual({ dateKey: '2026-12-01', isCurrentMonth: true })
    expect(grid.at(-1)).toEqual({ dateKey: '2027-01-03', isCurrentMonth: false })
    // February 2027 starts on a Monday and fills exactly four weeks.
    expect(getMonthGrid('2027-02-10')).toHaveLength(28)
  })

  it('moves by month, clamping to shorter months', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2026-12-11', 1)).toBe('2027-01-11')
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28')
  })

  it('steps by day, week or month', () => {
    expect(shiftDate(TODAY, 'day', 1)).toBe('2026-12-12')
    expect(shiftDate(TODAY, 'week', -1)).toBe('2026-12-04')
    expect(shiftDate(TODAY, 'month', 1)).toBe('2027-01-11')
  })

  it('labels each view', () => {
    expect(formatRangeLabel('day', TODAY)).toBe('Friday, 11 December 2026')
    expect(formatRangeLabel('week', TODAY)).toBe('7 – 13 Dec 2026')
    expect(formatRangeLabel('week', '2026-12-02')).toBe('30 Nov – 6 Dec 2026')
    expect(formatRangeLabel('week', '2026-12-31')).toBe('28 Dec 2026 – 3 Jan 2027')
    expect(formatRangeLabel('month', TODAY)).toBe('December 2026')
  })

  it('validates URL values', () => {
    expect(isValidDateKey('2026-12-11')).toBe(true)
    expect(isValidDateKey('2026-02-30')).toBe(false)
    expect(isValidDateKey('11-12-2026')).toBe(false)
    expect(isValidDateKey(null)).toBe(false)
    expect(isCalendarView('week')).toBe(true)
    expect(isCalendarView('year')).toBe(false)
  })
})

describe('getDayAgenda', () => {
  const fixedEvents = [{ id: 'strategy', title: 'Strategy', daysOfWeek: [5], startTime: '09:00', endTime: '10:30', category: 'class' }]
  const events = [
    { id: 'quiz', title: 'Quiz', type: 'exam', date: TODAY, startTime: '16:30', endTime: '17:15' },
    { id: 'fest', title: 'Fest', type: 'event', date: TODAY, startTime: null },
  ]
  const tasks = [
    { id: 'planned', title: 'Planned', priority: 1, status: 'todo', dueDate: TODAY },
    { id: 'due-p3', title: 'Due P3', priority: 3, status: 'todo', dueDate: TODAY },
    { id: 'due-p1', title: 'Due P1', priority: 1, status: 'todo', dueDate: TODAY },
    { id: 'done', title: 'Done', priority: 1, status: 'done', dueDate: TODAY },
    { id: 'overdue', title: 'Overdue', priority: 2, status: 'todo', dueDate: '2026-12-09' },
    { id: 'old-done', title: 'Old done', priority: 2, status: 'done', dueDate: '2026-12-09' },
  ]
  const scheduleBlocks = [{ id: 'b1', date: TODAY, kind: 'task', refId: 'planned', startTime: '19:00', endTime: '20:00' }]
  const agenda = getDayAgenda({ fixedEvents, events, tasks, scheduleBlocks, dateKey: TODAY, today: TODAY })

  it('puts classes, timed events and planned blocks on the timeline with source ids', () => {
    expect(agenda.timed.map((item) => [item.kind, item.refId ?? item.taskId])).toEqual([
      ['fixed', 'strategy'],
      ['event', 'quiz'],
      ['task', 'planned'],
    ])
  })

  it('lists all-day events and unplanned due tasks, open first, with overdue ones today', () => {
    expect(agenda.allDay.map((event) => event.id)).toEqual(['fest'])
    expect(agenda.dueTasks.map((task) => task.id)).toEqual(['due-p1', 'overdue', 'due-p3', 'done'])
  })

  it('shows overdue tasks only on today', () => {
    const tomorrow = getDayAgenda({ fixedEvents, events, tasks, scheduleBlocks, dateKey: '2026-12-12', today: TODAY })
    expect(tomorrow.dueTasks).toEqual([])
    const past = getDayAgenda({ fixedEvents, events, tasks, scheduleBlocks, dateKey: '2026-12-09', today: TODAY })
    expect(past.dueTasks.map((task) => task.id)).toEqual(['overdue', 'old-done'])
  })

  it('summarises the day', () => {
    const slots = [{ minutes: 45 }, { minutes: 90 }]
    expect(summarizeDay(agenda, slots)).toEqual({
      classCount: 1,
      examCount: 1,
      eventCount: 1,
      taskCount: 4,
      dueCount: 3,
      focusMinutes: 60,
      freeMinutes: 135,
    })
  })

  it('marks days for the strip and month grid', () => {
    expect(getDayMarkers({ fixedEvents, events, tasks, dateKey: TODAY })).toMatchObject({ classCount: 1, examCount: 1, dueCount: 3 })
    expect(getDayMarkers({ fixedEvents, events, tasks, dateKey: TODAY }).events.map((event) => event.id)).toEqual(['fest', 'quiz'])
    expect(getDayMarkers({ fixedEvents, events, tasks, dateKey: '2026-12-12' })).toMatchObject({ classCount: 0, examCount: 0, dueCount: 0 })
  })
})

describe('findFreeSlots', () => {
  const day = [timed('a', '09:00', '10:30'), timed('b', '11:00', '12:30'), timed('c', '14:00', '16:00')]

  it('finds gaps of 30+ minutes with a 10-minute buffer around commitments', () => {
    expect(findFreeSlots(day, { dayStart: '07:00', dayEnd: '18:00' })).toEqual([
      { startTime: '07:00', endTime: '08:50', minutes: 110 },
      { startTime: '12:40', endTime: '13:50', minutes: 70 },
      { startTime: '16:10', endTime: '18:00', minutes: 110 },
    ])
  })

  it('skips gaps that are too short once buffered', () => {
    // 10:30–11:00 is 30 minutes, but only 10 minutes once buffered.
    expect(findFreeSlots(day, { dayStart: '07:00', dayEnd: '18:00' }).some((slot) => slot.startTime === '10:40')).toBe(false)
  })

  it('merges overlapping commitments and ignores time already gone', () => {
    const overlapping = [timed('a', '09:00', '11:00'), timed('b', '10:00', '12:00')]
    expect(findFreeSlots(overlapping, { dayStart: '08:00', dayEnd: '14:00', fromMinutes: 12 * 60 + 30 })).toEqual([
      { startTime: '12:30', endTime: '14:00', minutes: 90 },
    ])
  })

  it('returns the whole day when nothing is planned, and nothing after the day ends', () => {
    expect(findFreeSlots([], { dayStart: '07:00', dayEnd: '23:00' })).toEqual([{ startTime: '07:00', endTime: '23:00', minutes: 960 }])
    expect(findFreeSlots([], { dayStart: '07:00', dayEnd: '23:00', fromMinutes: 23 * 60 + 10 })).toEqual([])
  })

  it('handles commitments outside the day', () => {
    expect(findFreeSlots([timed('late', '22:30', '23:45')], { dayStart: '21:00', dayEnd: '23:00' })).toEqual([
      { startTime: '21:00', endTime: '22:20', minutes: 80 },
    ])
  })

  it('merges free slots into the timeline in order', () => {
    const merged = mergeWithFreeTime(day, findFreeSlots(day, { dayStart: '07:00', dayEnd: '18:00' }))
    expect(merged.map((entry) => entry.type)).toEqual(['free', 'item', 'item', 'free', 'item', 'free'])
  })
})

describe('layoutLanes', () => {
  it('places overlapping blocks side by side and resets lanes after a gap', () => {
    const laid = layoutLanes([
      timed('long', '09:00', '11:00'),
      timed('mid', '09:30', '10:00'),
      timed('after-mid', '10:00', '10:30'),
      timed('later', '12:00', '13:00'),
    ])
    const byId = Object.fromEntries(laid.map((item) => [item.id, [item.lane, item.lanes]]))
    expect(byId).toEqual({ long: [0, 2], mid: [1, 2], 'after-mid': [1, 2], later: [0, 1] })
  })

  it('uses three lanes for three-way overlaps', () => {
    const laid = layoutLanes([timed('a', '09:00', '10:00'), timed('b', '09:15', '10:00'), timed('c', '09:30', '10:30')])
    expect(laid.map((item) => item.lane)).toEqual([0, 1, 2])
    expect(new Set(laid.map((item) => item.lanes))).toEqual(new Set([3]))
  })
})

describe('getHourRange', () => {
  it('covers the user’s day and stretches for earlier or later items', () => {
    expect(getHourRange([], { dayStart: '07:00', dayEnd: '23:00' })).toEqual({ startHour: 7, endHour: 23 })
    expect(getHourRange([timed('x', '06:30', '07:30'), timed('y', '22:00', '23:20')], { dayStart: '07:00', dayEnd: '23:00' })).toEqual({ startHour: 6, endHour: 24 })
  })
})

describe('getNextExam', () => {
  it('finds the soonest exam from today on', () => {
    const events = [
      { id: 'past', type: 'exam', date: '2026-12-01', title: 'Past' },
      { id: 'talk', type: 'event', date: '2026-12-12', title: 'Talk' },
      { id: 'later', type: 'exam', date: '2026-12-20', title: 'Later' },
      { id: 'soon', type: 'exam', date: '2026-12-15', title: 'Soon' },
    ]
    expect(getNextExam(events, TODAY).id).toBe('soon')
    expect(getNextExam([], TODAY)).toBeNull()
  })
})

describe('labels', () => {
  const summary = { classCount: 3, examCount: 1, eventCount: 0, taskCount: 1, dueCount: 1, focusMinutes: 0, freeMinutes: 230 }

  it('names timeline items for screen readers', () => {
    const strategy = { kind: 'fixed', category: 'class', title: 'Strategy', startTime: '09:00', endTime: '10:30' }
    expect(getItemKindLabel(strategy)).toBe('Class')
    expect(getItemKindLabel({ kind: 'fixed', category: 'mystery' })).toBe('Commitment')
    expect(getItemKindLabel({ kind: 'event', eventType: 'exam' })).toBe('Exam')
    expect(getItemKindLabel({ kind: 'event', eventType: 'event' })).toBe('Event')
    expect(describeTimelineItem(strategy)).toBe('Strategy, 9:00 am to 10:30 am, Class')
    expect(describeTimelineItem({ kind: 'task', title: 'Read', startTime: '22:00', endTime: '22:20', isCompleted: true })).toBe(
      'Read, 10:00 pm to 10:20 pm, Planned task, done',
    )
  })

  it('describes day markers, with singular and plural forms', () => {
    expect(describeMarkers({ classCount: 1, examCount: 1, events: [{}, {}], dueCount: 2 })).toBe(', 1 class, 1 exam, 1 event, 2 tasks due')
    expect(describeMarkers({ classCount: 3, examCount: 0, events: [], dueCount: 1 })).toBe(', 3 classes, 1 task due')
    expect(describeMarkers({ classCount: 0, examCount: 0, events: [], dueCount: 0 })).toBe(', nothing planned')
  })

  it('summarises a day in one line', () => {
    expect(formatDaySummary(summary)).toBe('3 classes · 1 exam · 1 task · 3h 50m free')
    expect(formatDaySummary({ ...summary, classCount: 0, examCount: 0, taskCount: 0, freeMinutes: 0 })).toBe('Nothing planned')
  })

  it('formats day and hour labels', () => {
    expect(formatDayLabel(TODAY)).toBe('Friday 11 December')
    expect(formatDayLabel(TODAY, { withYear: true })).toBe('Friday 11 December 2026')
    expect(formatHourLabel(9)).toBe('9 am')
    expect(formatHourLabel(12)).toBe('12 pm')
    expect(formatHourLabel(22)).toBe('10 pm')
  })
})
