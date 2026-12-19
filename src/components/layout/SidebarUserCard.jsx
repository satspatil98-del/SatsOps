import { Link } from 'react-router'
import { isFeatureAvailable } from '../../config/navigation.js'
import { cn } from '../../lib/cn.js'
import { useProfile, useXp } from '../../state/hooks.js'
import { LevelBadge } from '../gamification/LevelBadge.jsx'
import { XpBar } from '../gamification/XpBar.jsx'

/** Profile and level summary at the bottom of the sidebar; links to Achievements once that page is built. */
export function SidebarUserCard({ isRail = false, onNavigate }) {
  const profile = useProfile()
  const xp = useXp()

  const content = isRail ? (
    <LevelBadge level={xp.level} size="md" />
  ) : (
    <>
      <div className="flex items-center gap-2.5">
        <LevelBadge level={xp.level} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-ink">{profile.name}</p>
          <p className="truncate text-[12px] text-ink-subtle">
            Level {xp.level} · {xp.rank}
          </p>
        </div>
      </div>
      <div className="mt-2.5">
        <XpBar {...xp} compact />
        <p className="mt-1.5 text-[11.5px] text-ink-subtle tabular">
          {xp.xpRemaining} XP to Level {xp.level + 1}
        </p>
      </div>
    </>
  )
  const boxClass = cn('block rounded-xl', isRail ? 'p-1.5' : 'border border-line p-3')
  const summary = `${profile.name}: Level ${xp.level} ${xp.rank}, ${xp.xpRemaining} XP to next level`

  if (!isFeatureAvailable('achievements')) {
    return (
      <div role="group" aria-label={summary} className={boxClass}>
        {content}
      </div>
    )
  }
  return (
    <Link
      to="/achievements"
      onClick={onNavigate}
      aria-label={`${summary}. View achievements`}
      className={cn(boxClass, 'transition-colors duration-150 hover:bg-surface-hover')}
    >
      {content}
    </Link>
  )
}
