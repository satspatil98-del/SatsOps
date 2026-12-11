import { Zap } from 'lucide-react'
import { LevelBadge } from '../../../components/gamification/LevelBadge.jsx'
import { XpBar } from '../../../components/gamification/XpBar.jsx'
import { Badge } from '../../../components/ui/Badge.jsx'
import { Card } from '../../../components/ui/Card.jsx'
import { cn } from '../../../lib/cn.js'
import { toDateKey } from '../../../lib/dates.js'
import { getNextRank } from '../../../lib/gamification.js'
import { useXp } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

export function LevelCard({ className }) {
  const xp = useXp()
  const { today } = useDashboardData()
  const nextRank = getNextRank(xp.level)
  const xpToday = Math.max(
    0,
    xp.events
      .filter((event) => toDateKey(new Date(event.occurredAt)) === today)
      .reduce((total, event) => total + event.amount, 0),
  )

  return (
    <Card className={cn('relative overflow-hidden p-5', className)} aria-labelledby="level-card-title">
      {/* Subtle gold glow, the only decorative flourish on the dashboard. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-xp-300/25 blur-3xl dark:bg-xp-500/10"
      />
      <div className="relative flex items-center gap-4">
        <LevelBadge level={xp.level} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="level-card-title" className="text-lg font-semibold tracking-tight text-ink">
              Level {xp.level}
            </h2>
            <Badge tone="xp">{xp.rank}</Badge>
          </div>
          <p className="mt-0.5 text-[13px] text-ink-subtle tabular">
            {xp.totalXp.toLocaleString('en-IN')} XP earned in total
          </p>
        </div>
      </div>

      <div className="relative mt-5">
        <XpBar {...xp} />
      </div>

      <div className="relative mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line pt-3 text-[12.5px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-xp-700 dark:text-xp-300 tabular">
          <Zap size={13} aria-hidden="true" className="fill-current" />+{xpToday} XP today
        </span>
        {nextRank && (
          <span className="text-ink-subtle">
            Next rank: <span className="font-medium text-ink-muted">{nextRank.title}</span> at Level {nextRank.minLevel}
          </span>
        )}
      </div>
    </Card>
  )
}
