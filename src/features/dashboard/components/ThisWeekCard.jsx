import { CalendarCheck, CircleCheck, Flame, Repeat, Target, TrendingDown, TrendingUp, Trophy, Zap } from 'lucide-react'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { CardLink } from '../../../components/ui/CardLink.jsx'
import { ProgressBar } from '../../../components/ui/ProgressBar.jsx'
import { isFeatureAvailable } from '../../../config/navigation.js'
import { cn } from '../../../lib/cn.js'
import { getWeekSummary } from '../../../lib/dashboard.js'
import { formatWeekdayInitial, formatWeekdayShort } from '../../../lib/dates.js'
import { getGoalProgress } from '../../../lib/goals.js'
import { useGoals, useHabits, useTasks, useXp } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

function XpChart({ days, today }) {
  const max = Math.max(1, ...days.map((day) => day.xp))
  const summary = days.map((day) => `${formatWeekdayShort(day.dateKey)} ${day.xp} XP`).join(', ')
  return (
    <div role="img" aria-label={`XP earned per day over the last 7 days: ${summary}`} className="mt-4">
      <div className="flex h-24 items-end gap-1.5 sm:gap-2">
        {days.map((day) => (
          <div key={day.dateKey} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            <span className="pointer-events-none absolute -top-4 text-[10.5px] font-medium text-ink-muted opacity-0 transition-opacity group-hover:opacity-100 tabular">
              {day.xp}
            </span>
            <div
              className={cn(
                'w-full max-w-8 rounded-[5px] transition-[height] duration-700 ease-out',
                day.dateKey === today
                  ? 'bg-linear-to-t from-xp-500 to-xp-400'
                  : 'bg-xp-200/80 group-hover:bg-xp-300 dark:bg-xp-500/25 dark:group-hover:bg-xp-500/40',
              )}
              style={{ height: `${Math.max(5, (day.xp / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 sm:gap-2" aria-hidden="true">
        {days.map((day) => (
          <span key={day.dateKey} className={cn('flex-1 text-center text-[10.5px]', day.dateKey === today ? 'font-semibold text-ink' : 'text-ink-subtle')}>
            {formatWeekdayInitial(day.dateKey)}
          </span>
        ))}
      </div>
    </div>
  )
}

function Stat({ icon: Icon, iconClass, label, value }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-surface-muted/70 px-3 py-2.5">
      <Icon size={16} aria-hidden="true" className={cn('shrink-0', iconClass)} />
      <div className="min-w-0">
        <p className="text-[15px] leading-5 font-semibold text-ink tabular">{value}</p>
        <p className="truncate text-[11.5px] text-ink-subtle">{label}</p>
      </div>
    </div>
  )
}

/**
 * The last seven days: XP per day, tasks finished and the daily average, then
 * habit consistency and the best streak once the Habit Tracker is built (the
 * best day and active days until then), and goal progress once Goals is built.
 */
export function ThisWeekCard({ className }) {
  const { events: xpEvents } = useXp()
  const tasks = useTasks()
  const habits = useHabits()
  const goals = useGoals()
  const { today } = useDashboardData()
  const week = getWeekSummary({ xpEvents, tasks, habits, today })
  const showsHabits = isFeatureAvailable('habits')
  const showsGoals = isFeatureAvailable('goals')

  return (
    <Card className={cn('flex flex-col', className)} aria-labelledby="this-week-title">
      <CardHeader icon={TrendingUp} title="This week" titleId="this-week-title" meta="Last 7 days" />
      <div
        className={cn(
          'grid gap-x-8 gap-y-6 px-5 pb-5 md:grid-cols-2',
          showsGoals && 'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.2fr)]',
        )}
      >
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-[26px] leading-none font-semibold tracking-tight text-ink tabular">
              {week.xpTotal.toLocaleString('en-IN')}
              <span className="ml-1 text-[13px] font-medium text-ink-subtle">XP</span>
            </p>
            {week.xpChange !== null && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 text-[12.5px] font-medium tabular',
                  week.xpChange >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
                )}
              >
                {week.xpChange >= 0 ? <TrendingUp size={14} aria-hidden="true" /> : <TrendingDown size={14} aria-hidden="true" />}
                {week.xpChange >= 0 ? '+' : ''}
                {week.xpChange}% vs last week
              </span>
            )}
          </div>
          <XpChart days={week.xpDays} today={today} />
        </div>

        <div className="grid grid-cols-2 content-start gap-2">
          <Stat icon={CircleCheck} iconClass="text-brand-500" label="Tasks finished" value={week.tasksDone} />
          {showsHabits ? (
            <>
              <Stat
                icon={Repeat}
                iconClass="text-emerald-500"
                label="Habit check-ins"
                value={week.habitRate === null ? '–' : `${Math.round(week.habitRate * 100)}%`}
              />
              <Stat icon={Flame} iconClass="text-orange-500" label="Best streak" value={`${week.bestStreak} ${week.bestStreak === 1 ? 'day' : 'days'}`} />
            </>
          ) : (
            <>
              <Stat icon={CalendarCheck} iconClass="text-emerald-500" label="Days with XP" value={`${week.activeDays} of 7`} />
              <Stat
                icon={Trophy}
                iconClass="text-orange-500"
                label={week.bestDay ? `Best day · ${formatWeekdayShort(week.bestDay.dateKey)}` : 'Best day'}
                value={week.bestDay ? `${week.bestDay.xp} XP` : '–'}
              />
            </>
          )}
          <Stat icon={Zap} iconClass="text-xp-500" label="Daily average" value={`${Math.round(week.xpTotal / 7)} XP`} />
        </div>

        {showsGoals && (
          <div className="md:col-span-2 lg:col-span-1">
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                <Target size={15} aria-hidden="true" className="text-ink-subtle" />
                Goals
              </p>
              <CardLink to="/goals">All goals</CardLink>
            </div>
            {goals.length === 0 ? (
              <p className="rounded-lg bg-surface-muted/70 px-3 py-2.5 text-[12.5px] text-ink-subtle">
                Add a goal with milestones to follow its progress here.
              </p>
            ) : (
              <ul className="space-y-3.5">
                {goals.slice(0, 3).map((goal) => {
                  const value = getGoalProgress(goal)
                  return (
                    <li key={goal.id}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[12.5px]">
                        <span className="truncate text-ink">{goal.title}</span>
                        <span className="shrink-0 font-semibold text-ink tabular">{Math.round(value * 100)}%</span>
                      </div>
                      <ProgressBar value={value} label={`${goal.title} progress`} />
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}
