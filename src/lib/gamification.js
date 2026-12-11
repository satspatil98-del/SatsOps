import { toDateKey } from './dates.js'

/**
 * XP, levels and ranks. All XP lives in an append-only ledger of XpEvents:
 *   { id, userId, sourceType, sourceId, amount, reason, occurredAt }
 * Totals and levels are always derived from the ledger, never stored.
 */

/** XP awarded for completing a task, by priority (1 = urgent … 4 = low). */
export const XP_BY_PRIORITY = Object.freeze({ 1: 40, 2: 25, 3: 15, 4: 10 })

export const HABIT_CHECK_IN_XP = 10

/** Bonus XP when a habit streak reaches exactly this many days. */
export const STREAK_BONUSES = Object.freeze({ 7: 50, 30: 200 })

export const GOAL_MILESTONE_XP = 75
export const GOAL_COMPLETED_XP = 250

/** Rank titles, ordered by the minimum level that earns them. */
export const RANKS = Object.freeze([
  { minLevel: 1, title: 'Initiate' },
  { minLevel: 5, title: 'Operator' },
  { minLevel: 10, title: 'Specialist' },
  { minLevel: 15, title: 'Strategist' },
  { minLevel: 20, title: 'Architect' },
  { minLevel: 30, title: 'Commander' },
])

export function xpForTask(task) {
  return XP_BY_PRIORITY[task.priority] ?? XP_BY_PRIORITY[4]
}

/** XP needed to go from `level` to `level + 1`. */
export function xpToNextLevel(level) {
  return 100 + 50 * (level - 1)
}

/** Cumulative XP needed to reach `level` (level 1 = 0 XP). */
export function totalXpForLevel(level) {
  const steps = level - 1
  return 100 * steps + 25 * steps * (steps - 1)
}

export function getRank(level) {
  let rank = RANKS[0]
  for (const candidate of RANKS) {
    if (level >= candidate.minLevel) rank = candidate
  }
  return rank.title
}

/** The next rank above `level`, or null at the top. */
export function getNextRank(level) {
  return RANKS.find((rank) => rank.minLevel > level) ?? null
}

/**
 * Level details for a running XP total.
 * @returns {{ level, rank, totalXp, xpIntoLevel, xpForNextLevel, xpRemaining, progress }}
 */
export function getLevelProgress(totalXp) {
  const safeXp = Math.max(0, Math.floor(totalXp))
  let level = 1
  while (safeXp >= totalXpForLevel(level + 1)) level += 1

  const xpIntoLevel = safeXp - totalXpForLevel(level)
  const xpForNextLevel = xpToNextLevel(level)

  return {
    level,
    rank: getRank(level),
    totalXp: safeXp,
    xpIntoLevel,
    xpForNextLevel,
    xpRemaining: xpForNextLevel - xpIntoLevel,
    progress: xpIntoLevel / xpForNextLevel,
  }
}

/** Sum of a list of XP events (never below zero). */
export function sumXp(events) {
  return Math.max(
    0,
    events.reduce((total, event) => total + event.amount, 0),
  )
}

/** Net XP currently held from one source (used to reverse an award exactly). */
export function netXpForSource(events, sourceType, sourceId) {
  return events
    .filter((event) => event.sourceType === sourceType && event.sourceId === sourceId)
    .reduce((total, event) => total + event.amount, 0)
}

/** XP earned per date key, for the given list of date keys. */
export function xpByDay(events, dateKeys) {
  const totals = Object.fromEntries(dateKeys.map((key) => [key, 0]))
  for (const event of events) {
    const key = toDateKey(new Date(event.occurredAt))
    if (key in totals) totals[key] += event.amount
  }
  return dateKeys.map((dateKey) => ({ dateKey, xp: Math.max(0, totals[dateKey]) }))
}
