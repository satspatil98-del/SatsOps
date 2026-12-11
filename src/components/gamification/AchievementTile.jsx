import { Lock } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { ACHIEVEMENT_ICONS, FALLBACK_ACHIEVEMENT_ICON, TIER_STYLES } from './achievementIcons.js'

/** One achievement: medallion + title + status line. */
export function AchievementTile({ achievement, unlockedLabel, className }) {
  const isUnlocked = Boolean(unlockedLabel)
  const Icon = isUnlocked ? (ACHIEVEMENT_ICONS[achievement.icon] ?? FALLBACK_ACHIEVEMENT_ICON) : Lock

  return (
    <div className={cn('flex items-center gap-3 rounded-lg p-2', className)}>
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-full ring-1 ring-inset',
          isUnlocked ? TIER_STYLES[achievement.tier] : 'bg-surface-muted text-ink-subtle ring-line',
        )}
      >
        <Icon size={16} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className={cn('truncate text-[13px] font-medium', isUnlocked ? 'text-ink' : 'text-ink-muted')}>
          {achievement.title}
        </p>
        <p className="truncate text-[12px] text-ink-subtle">
          {isUnlocked ? unlockedLabel : achievement.description}
        </p>
      </div>
    </div>
  )
}
