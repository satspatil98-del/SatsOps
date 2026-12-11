import { Link } from 'react-router'
import { Menu } from 'lucide-react'
import { useXp } from '../../state/hooks.js'
import { LevelBadge } from '../gamification/LevelBadge.jsx'
import { IconButton } from '../ui/IconButton.jsx'
import { BrandMark } from './BrandMark.jsx'

/** Top bar shown below the `md` breakpoint. */
export function MobileTopBar({ onOpenMenu }) {
  const xp = useXp()

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-line bg-surface/85 px-2 backdrop-blur-md md:hidden">
      <div className="flex items-center gap-1">
        <IconButton icon={Menu} label="Open navigation" onClick={onOpenMenu} />
        <Link to="/" aria-label="SatsOps dashboard" className="rounded-md">
          <BrandMark />
        </Link>
      </div>
      <Link
        to="/achievements"
        aria-label={`Level ${xp.level} ${xp.rank}. View achievements`}
        className="flex items-center gap-2 rounded-lg py-1 pr-2 pl-1 transition-colors hover:bg-surface-hover"
      >
        <LevelBadge level={xp.level} size="sm" />
        <span className="text-[12.5px] font-medium text-ink-muted tabular">
          {xp.xpIntoLevel}/{xp.xpForNextLevel} XP
        </span>
      </Link>
    </header>
  )
}
