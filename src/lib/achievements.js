/**
 * Static achievement definitions. Unlock records ({ achievementKey, unlockedAt })
 * live in user data. Automatic unlocking arrives with the achievement engine (Phase 5).
 * `icon` is a key the UI maps to an icon component, keeping this module UI-free.
 */
export const ACHIEVEMENTS = Object.freeze([
  {
    key: 'first-light',
    title: 'First Light',
    description: 'Complete your first task.',
    icon: 'sunrise',
    tier: 'bronze',
  },
  {
    key: 'early-operator',
    title: 'Early Operator',
    description: 'Complete a task before 8 a.m.',
    icon: 'coffee',
    tier: 'bronze',
  },
  {
    key: 'seven-strong',
    title: 'Seven Strong',
    description: 'Keep a habit streak for 7 days.',
    icon: 'flame',
    tier: 'silver',
  },
  {
    key: 'clean-slate',
    title: 'Clean Slate',
    description: 'Finish every task planned for a day.',
    icon: 'check',
    tier: 'silver',
  },
  {
    key: 'milestone-maker',
    title: 'Milestone Maker',
    description: 'Reach your first goal milestone.',
    icon: 'target',
    tier: 'silver',
  },
  {
    key: 'deep-work',
    title: 'Deep Work',
    description: 'Log 4 focus hours in a single day.',
    icon: 'timer',
    tier: 'gold',
  },
])

export function getAchievement(key) {
  return ACHIEVEMENTS.find((achievement) => achievement.key === key) ?? null
}
