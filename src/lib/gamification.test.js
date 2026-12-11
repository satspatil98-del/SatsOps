import { describe, expect, it } from 'vitest'
import {
  getLevelProgress,
  getNextRank,
  getRank,
  netXpForSource,
  sumXp,
  totalXpForLevel,
  xpForTask,
  xpToNextLevel,
} from './gamification.js'

describe('level curve', () => {
  it('needs 100 XP for level 2, then 50 more per level', () => {
    expect(xpToNextLevel(1)).toBe(100)
    expect(xpToNextLevel(2)).toBe(150)
    expect(xpToNextLevel(9)).toBe(500)
  })

  it('accumulates totals per level', () => {
    expect(totalXpForLevel(1)).toBe(0)
    expect(totalXpForLevel(2)).toBe(100)
    expect(totalXpForLevel(3)).toBe(250)
    expect(totalXpForLevel(5)).toBe(700)
    expect(totalXpForLevel(10)).toBe(2700)
  })

  it.each([
    [0, 1],
    [99, 1],
    [100, 2],
    [249, 2],
    [250, 3],
    [2699, 9],
    [2700, 10],
  ])('%i XP is level %i', (xp, level) => {
    expect(getLevelProgress(xp).level).toBe(level)
  })

  it('reports progress inside the current level', () => {
    expect(getLevelProgress(2585)).toMatchObject({
      level: 9,
      rank: 'Operator',
      xpIntoLevel: 385,
      xpForNextLevel: 500,
      xpRemaining: 115,
      progress: 0.77,
    })
  })

  it('treats negative totals as zero', () => {
    expect(getLevelProgress(-50)).toMatchObject({ level: 1, totalXp: 0, xpIntoLevel: 0 })
  })
})

describe('ranks', () => {
  it.each([
    [1, 'Initiate'],
    [4, 'Initiate'],
    [5, 'Operator'],
    [10, 'Specialist'],
    [19, 'Strategist'],
    [20, 'Architect'],
    [45, 'Commander'],
  ])('level %i is %s', (level, rank) => {
    expect(getRank(level)).toBe(rank)
  })

  it('knows the next rank, and that the top rank has none', () => {
    expect(getNextRank(9)).toMatchObject({ title: 'Specialist', minLevel: 10 })
    expect(getNextRank(30)).toBeNull()
  })
})

describe('XP ledger helpers', () => {
  const events = [
    { sourceType: 'task', sourceId: 'a', amount: 40 },
    { sourceType: 'task', sourceId: 'a', amount: -40 },
    { sourceType: 'task', sourceId: 'a', amount: 40 },
    { sourceType: 'habit', sourceId: 'h:2026-12-11', amount: 10 },
    { sourceType: 'habit', sourceId: 'h:2026-12-11', amount: 50 },
  ]

  it('sums the ledger', () => {
    expect(sumXp(events)).toBe(100)
    expect(sumXp([{ amount: -10 }])).toBe(0)
  })

  it('computes net XP per source so reversals are exact', () => {
    expect(netXpForSource(events, 'task', 'a')).toBe(40)
    expect(netXpForSource(events, 'habit', 'h:2026-12-11')).toBe(60)
    expect(netXpForSource(events, 'task', 'missing')).toBe(0)
  })

  it('awards task XP by priority', () => {
    expect([1, 2, 3, 4].map((priority) => xpForTask({ priority }))).toEqual([40, 25, 15, 10])
    expect(xpForTask({ priority: 99 })).toBe(10)
  })
})
