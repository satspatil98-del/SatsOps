import { Link } from 'react-router'
import { Zap } from 'lucide-react'
import { ACHIEVEMENT_ICONS, FALLBACK_ACHIEVEMENT_ICON } from '../../../components/gamification/achievementIcons.js'
import { LevelBadge } from '../../../components/gamification/LevelBadge.jsx'
import { XpBar } from '../../../components/gamification/XpBar.jsx'
import { Badge } from '../../../components/ui/Badge.jsx'
import { isFeatureAvailable } from '../../../config/navigation.js'
import { cn } from '../../../lib/cn.js'
import { ACHIEVEMENTS } from '../../../lib/achievements.js'
import { toDateKey } from '../../../lib/dates.js'
import { useUserAchievements, useXp } from '../../../state/hooks.js'

/** The most recently unlocked achievement, or null. */
function useLatestAchievement() {
  const records = useUserAchievements()
  const latest = [...records].sort((a, b) => b.unlockedAt.localeCompare(a.unlockedAt))[0]
  return latest ? (ACHIEVEMENTS.find((achievement) => achievement.key === latest.achievementKey) ?? null) : null
}

/** Level, rank, XP bar, XP earned today and the latest badge (once Achievements is built), along the bottom of the Today card. */
export function LevelStrip({ today, className }) {
  const xp = useXp()
  const latest = useLatestAchievement()
  const AchievementIcon = latest ? (ACHIEVEMENT_ICONS[latest.icon] ?? FALLBACK_ACHIEVEMENT_ICON) : null
  const xpToday = Math.max(
    0,
    xp.events.filter((event) => toDateKey(new Date(event.occurredAt)) === today).reduce((total, event) => total + event.amount, 0),
  )

  return (
    <section
      aria-labelledby="level-title"
      className={cn('grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-3 lg:grid-cols-[auto_minmax(0,14rem)_minmax(0,1fr)_auto] lg:gap-x-6', className)}
    >
      <LevelBadge level={xp.level} size="md" />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="level-title" className="text-[15px] font-semibold tracking-tight text-ink">
            Level {xp.level}
          </h2>
          <Badge tone="xp">{xp.rank}</Badge>
        </div>
        <p className="mt-0.5 text-[12.5px] text-ink-subtle tabular">{xp.totalXp.toLocaleString('en-IN')} XP earned in total</p>
      </div>
      <div className="col-span-2 lg:col-span-1">
        <XpBar {...xp} />
      </div>
      <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] lg:col-span-1 lg:flex-col lg:items-end lg:gap-1.5">
        <span className="inline-flex items-center gap-1.5 font-medium text-xp-700 tabular dark:text-xp-300">
          <Zap size={13} aria-hidden="true" className="fill-current" />+{xpToday} XP today
        </span>
        {latest && isFeatureAvailable('achievements') && (
          <Link
            to="/achievements"
            className="inline-flex items-center gap-1.5 rounded-md text-ink-muted transition-colors duration-150 hover:text-ink"
          >
            <AchievementIcon size={13} aria-hidden="true" className="text-xp-600 dark:text-xp-400" />
            <span>
              Latest badge: <span className="font-medium text-ink">{latest.title}</span>
            </span>
          </Link>
        )}
      </div>
    </section>
  )
}
