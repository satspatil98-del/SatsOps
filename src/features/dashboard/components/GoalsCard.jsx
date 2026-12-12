import { Briefcase, HeartPulse, Sparkles, Target } from 'lucide-react'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { CardLink } from '../../../components/ui/CardLink.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { ProgressBar } from '../../../components/ui/ProgressBar.jsx'
import { cn } from '../../../lib/cn.js'
import { diffInDays, formatShortDate } from '../../../lib/dates.js'
import { getGoalProgress, getNextMilestone } from '../../../lib/goals.js'
import { useGoals } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

const CATEGORY_ICONS = { Career: Briefcase, Health: HeartPulse }

function GoalRow({ goal, today }) {
  const Icon = CATEGORY_ICONS[goal.category] ?? Sparkles
  const progress = getGoalProgress(goal)
  const next = getNextMilestone(goal)
  const daysLeft = diffInDays(today, goal.targetDate)
  const done = goal.milestones.filter((milestone) => milestone.isDone).length

  return (
    <li className="py-3.5 first:pt-1 last:pb-1">
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
          <Icon size={15} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="truncate text-sm font-medium text-ink">{goal.title}</p>
            <span className="shrink-0 text-[13px] font-semibold text-ink tabular">{Math.round(progress * 100)}%</span>
          </div>
          <p className="mt-0.5 text-[12px] text-ink-subtle tabular">
            {goal.category} · {done}/{goal.milestones.length} milestones · by {formatShortDate(goal.targetDate)}
            {daysLeft >= 0 && ` (${daysLeft} days left)`}
          </p>
          <ProgressBar value={progress} className="mt-2.5" label={`${goal.title} progress`} />
          {next && (
            <p className="mt-2 truncate text-[12px] text-ink-muted">
              <span className="text-ink-subtle">Next:</span> {next.title}
            </p>
          )}
        </div>
      </div>
    </li>
  )
}

export function GoalsCard({ className }) {
  const goals = useGoals()
  const { today } = useDashboardData()

  return (
    <Card className={cn('flex flex-col', className)} aria-labelledby="goals-title">
      <CardHeader
        icon={Target}
        title="Goals"
        titleId="goals-title"
        meta={goals.length > 0 ? `${goals.length} active` : undefined}
        action={<CardLink to="/goals">All goals</CardLink>}
      />
      {goals.length > 0 ? (
        <ul className="divide-y divide-line px-5 pb-4">
          {goals.map((goal) => (
            <GoalRow key={goal.id} goal={goal} today={today} />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="Goals with milestones and linked tasks arrive in Phase 4."
          className="pt-2 pb-8"
        />
      )}
    </Card>
  )
}
