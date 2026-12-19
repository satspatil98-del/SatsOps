import { describe, expect, it } from 'vitest'
import {
  filterTasks,
  getCategories,
  getTaskStats,
  getTasksForToday,
  getUpcomingTasks,
  groupTasksByDue,
  isOverdue,
  TITLE_MAX_LENGTH,
  validateTaskInput,
} from './tasks.js'

const TODAY = '2026-12-11'
const task = (id, overrides) => ({ id, title: id, priority: 3, status: 'todo', completedAt: null, estimatedMinutes: 30, ...overrides })

const tasks = [
  task('p3-today', { dueDate: TODAY }),
  task('p1-today', { dueDate: TODAY, priority: 1 }),
  task('overdue', { dueDate: '2026-12-10', priority: 4 }),
  task('done-today', { dueDate: TODAY, status: 'done', completedAt: new Date(2026, 11, 11, 9).toISOString() }),
  task('done-yesterday', { dueDate: '2026-12-10', status: 'done', completedAt: new Date(2026, 11, 10, 9).toISOString() }),
  task('tomorrow', { dueDate: '2026-12-12', priority: 2 }),
  task('next-month', { dueDate: '2027-01-20' }),
]

describe('task selectors', () => {
  it('lists today’s tasks: overdue first, then by priority, done last', () => {
    expect(getTasksForToday(tasks, TODAY).map((item) => item.id)).toEqual([
      'overdue',
      'p1-today',
      'p3-today',
      'done-today',
    ])
  })

  it('flags overdue open tasks only', () => {
    expect(isOverdue(tasks[2], TODAY)).toBe(true)
    expect(isOverdue(tasks[4], TODAY)).toBe(false)
    expect(isOverdue(tasks[0], TODAY)).toBe(false)
  })

  it('summarises progress and remaining time', () => {
    expect(getTaskStats(getTasksForToday(tasks, TODAY))).toEqual({
      total: 4,
      completed: 1,
      remaining: 3,
      remainingMinutes: 90,
      progress: 0.25,
    })
    expect(getTaskStats([]).progress).toBe(0)
  })

  it('finds upcoming tasks within a horizon', () => {
    expect(getUpcomingTasks(tasks, TODAY, '2026-12-18').map((item) => item.id)).toEqual(['tomorrow'])
  })
})

describe('validateTaskInput', () => {
  it('trims and normalises valid input, defaulting the category', () => {
    const result = validateTaskInput({ title: '  Revise ratios  ', priority: '2', dueDate: '2026-12-14', estimatedMinutes: '45', category: ' ' })
    expect(result.isValid).toBe(true)
    expect(result.values).toEqual({
      title: 'Revise ratios',
      notes: '',
      priority: 2,
      dueDate: '2026-12-14',
      estimatedMinutes: 45,
      category: 'Personal',
      repeat: null,
    })
  })

  it('checks the repeat: a first day, at least one weekday, and a monthly date from the first day', () => {
    const base = { title: 'Weekly report', dueDate: '2026-12-14' }
    expect(validateTaskInput({ ...base, repeat: 'none' }).values.repeat).toBeNull()
    expect(validateTaskInput({ ...base, repeat: 'day' }).values.repeat).toEqual({ every: 'day' })
    expect(validateTaskInput({ ...base, repeat: 'weekday' }).values.repeat).toEqual({ every: 'weekday' })
    expect(validateTaskInput({ ...base, repeat: 'week', repeatDays: ['4', 1, 1] }).values.repeat).toEqual({ every: 'week', daysOfWeek: [1, 4] })
    expect(validateTaskInput({ ...base, repeat: 'week', repeatDays: [] }).errors.repeatDays).toBe('Pick at least one day.')
    expect(validateTaskInput({ ...base, dueDate: '2026-12-31', repeat: 'month' }).values.repeat).toEqual({ every: 'month', dayOfMonth: 31 })
    expect(validateTaskInput({ ...base, dueDate: '', repeat: 'day' }).errors.dueDate).toBe('Choose the first day it’s due.')
    expect(validateTaskInput({ ...base, repeat: 'fortnightly' }).values.repeat).toBeNull()
  })

  it('treats an empty due date and estimate as none', () => {
    const { values } = validateTaskInput({ title: 'Read', dueDate: '', estimatedMinutes: '' })
    expect(values.dueDate).toBeNull()
    expect(values.estimatedMinutes).toBe(0)
  })

  it('reports each invalid field', () => {
    const { errors, isValid } = validateTaskInput({ title: '   ', priority: 7, dueDate: '14/12/2026', estimatedMinutes: 900 })
    expect(isValid).toBe(false)
    expect(Object.keys(errors).sort()).toEqual(['dueDate', 'estimatedMinutes', 'priority', 'title'])
  })

  it('caps the title length', () => {
    expect(validateTaskInput({ title: 'x'.repeat(TITLE_MAX_LENGTH) }).isValid).toBe(true)
    expect(validateTaskInput({ title: 'x'.repeat(TITLE_MAX_LENGTH + 1) }).errors.title).toMatch(/under/)
  })
})

describe('getCategories', () => {
  it('merges custom categories with the defaults, sorted and unique', () => {
    const categories = getCategories([task('a', { category: 'Club' }), task('b', { category: 'Work' })])
    expect(categories).toContain('Club')
    expect(categories.filter((category) => category === 'Work')).toHaveLength(1)
    expect(categories).toEqual([...categories].sort())
  })
})

describe('filterTasks', () => {
  const list = [
    task('a', { title: 'Finance case', category: 'Academics', priority: 1 }),
    task('b', { title: 'Mock interview', category: 'Placements', priority: 2, notes: 'With the finance club' }),
    task('c', { title: 'Gym', category: 'Health', status: 'done' }),
  ]
  const ids = (filters) => filterTasks(list, filters).map((item) => item.id)

  it('shows open tasks by default', () => {
    expect(ids()).toEqual(['a', 'b'])
    expect(ids({ status: 'done' })).toEqual(['c'])
    expect(ids({ status: 'all' })).toEqual(['a', 'b', 'c'])
  })

  it('filters by priority (string or number) and category', () => {
    expect(ids({ priority: '1' })).toEqual(['a'])
    expect(ids({ priority: 2 })).toEqual(['b'])
    expect(ids({ category: 'Placements' })).toEqual(['b'])
  })

  it('searches titles and notes, ignoring case and spaces', () => {
    expect(ids({ query: '  FINANCE ' })).toEqual(['a', 'b'])
    expect(ids({ query: 'interview' })).toEqual(['b'])
  })
})

describe('groupTasksByDue', () => {
  it('buckets tasks in a fixed order and drops empty groups', () => {
    const groups = groupTasksByDue(
      [
        ...tasks,
        task('someday', { dueDate: null }),
        task('in-5-days', { dueDate: '2026-12-16', priority: 4 }),
        task('in-5-days-p1', { dueDate: '2026-12-16', priority: 1 }),
      ],
      { todayKey: TODAY, tomorrowKey: '2026-12-12', weekKey: '2026-12-18' },
    )
    expect(groups.map((group) => [group.key, group.tasks.map((item) => item.id)])).toEqual([
      ['overdue', ['overdue']],
      ['today', ['p1-today', 'p3-today']],
      ['tomorrow', ['tomorrow']],
      ['week', ['in-5-days-p1', 'in-5-days']],
      ['later', ['next-month']],
      ['someday', ['someday']],
      ['done', ['done-today', 'done-yesterday']],
    ])
    expect(groups.find((group) => group.key === 'week').label).toBe('Next 7 days')
  })

  it('returns no groups for no tasks', () => {
    expect(groupTasksByDue([], { todayKey: TODAY, tomorrowKey: '2026-12-12', weekKey: '2026-12-18' })).toEqual([])
  })
})
