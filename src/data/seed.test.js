import { describe, expect, it } from 'vitest'
import { addDays, timeToMinutes, toDateKey } from '../lib/dates.js'
import { getLevelProgress, sumXp } from '../lib/gamification.js'
import { getFixedEventsForDate } from '../lib/schedule.js'
import { createSeedData } from './seed.js'

// A Friday afternoon, so every seeded "today" timestamp is in the past.
const NOW = new Date(2026, 11, 11, 15, 30)

describe('sample data', () => {
  const data = createSeedData(NOW)
  const today = toDateKey(NOW)

  it('starts the user at Level 9 with 385/500 XP', () => {
    const progress = getLevelProgress(sumXp(data.xpEvents))
    expect(progress).toMatchObject({ level: 9, rank: 'Operator', xpIntoLevel: 385 })
  })

  it('backs the carried-over XP with real history, never a negative balance', () => {
    const carryOver = data.xpEvents.find((event) => event.sourceType === 'system')
    expect(carryOver.amount).toBeGreaterThan(0)
  })

  it('awards XP exactly once for every completed task', () => {
    const completed = data.tasks.filter((task) => task.completedAt)
    const taskEvents = data.xpEvents.filter((event) => event.sourceType === 'task')
    expect(taskEvents).toHaveLength(completed.length)
  })

  it('never schedules task blocks on top of fixed commitments, on any weekday', () => {
    for (let offset = 0; offset < 7; offset += 1) {
      const dateKey = addDays(today, offset)
      const fixed = getFixedEventsForDate(data.fixedEvents, dateKey)
      for (const block of data.scheduleBlocks) {
        const overlaps = fixed.some(
          (event) =>
            timeToMinutes(block.startTime) < timeToMinutes(event.endTime) &&
            timeToMinutes(event.startTime) < timeToMinutes(block.endTime),
        )
        expect(overlaps, `${block.startTime} on ${dateKey}`).toBe(false)
      }
    }
  })

  it('gives every entity an id and user id', () => {
    const entities = [...data.tasks, ...data.habits, ...data.goals, ...data.fixedEvents, ...data.xpEvents]
    expect(entities.every((entity) => entity.id && entity.userId)).toBe(true)
  })
})
