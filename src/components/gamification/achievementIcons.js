import { Check, Coffee, Flame, Sunrise, Target, Timer, Trophy } from 'lucide-react'

/** Maps achievement `icon` keys (from lib/achievements.js) to icon components. */
export const ACHIEVEMENT_ICONS = Object.freeze({
  sunrise: Sunrise,
  coffee: Coffee,
  flame: Flame,
  check: Check,
  target: Target,
  timer: Timer,
})

export const FALLBACK_ACHIEVEMENT_ICON = Trophy

export const TIER_STYLES = Object.freeze({
  bronze: 'bg-linear-to-br from-orange-100 to-orange-200 text-orange-800 ring-orange-300/70 dark:from-orange-500/20 dark:to-orange-700/20 dark:text-orange-300 dark:ring-orange-500/30',
  silver: 'bg-linear-to-br from-zinc-100 to-zinc-200 text-zinc-700 ring-zinc-300 dark:from-zinc-500/20 dark:to-zinc-600/20 dark:text-zinc-200 dark:ring-zinc-500/30',
  gold: 'bg-linear-to-br from-xp-100 to-xp-200 text-xp-800 ring-xp-300 dark:from-xp-500/20 dark:to-xp-600/20 dark:text-xp-300 dark:ring-xp-500/30',
})
