import { BookOpen, Brain, Check, Dumbbell, Flame, MoonStar, Repeat } from 'lucide-react'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { CardLink } from '../../../components/ui/CardLink.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { cn } from '../../../lib/cn.js'
import { formatWeekdayInitial, formatWeekdayShort, lastNDays } from '../../../lib/dates.js'
import { HABIT_CHECK_IN_XP, STREAK_BONUSES } from '../../../lib/gamification.js'
import { getCurrentStreak } from '../../../lib/streaks.js'
import { useAppActions, useHabits } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

const HABIT_ICONS = { dumbbell: Dumbbell, book: BookOpen, brain: Brain, moon: MoonStar }

function WeekDots({ log, days, today }) {
  const checked = new Set(log)
  return (
    <ol className="flex items-end gap-1.5" aria-label="Last 7 days">
      {days.map((dateKey) => {
        const isDone = checked.has(dateKey)
        return (
          <li key={dateKey} className="flex flex-col items-center gap-1">
            <span
              title={`${formatWeekdayShort(dateKey)}: ${isDone ? 'done' : 'missed'}`}
              className={cn(
                'size-2.5 rounded-full transition-colors',
                isDone ? 'bg-emerald-500' : 'bg-surface-muted ring-1 ring-line ring-inset',
                dateKey === today && 'ring-2 ring-emerald-500/30 ring-offset-1 ring-offset-surface',
              )}
            />
            <span className={cn('text-[10px] leading-none', dateKey === today ? 'font-semibold text-ink-muted' : 'text-ink-subtle')}>
              {formatWeekdayInitial(dateKey)}
            </span>
            <span className="sr-only">{`${formatWeekdayShort(dateKey)}: ${isDone ? 'done' : 'not done'}`}</span>
          </li>
        )
      })}
    </ol>
  )
}

function HabitRow({ habit, today, days, onToggle }) {
  const Icon = HABIT_ICONS[habit.icon] ?? Repeat
  const isDoneToday = habit.log.includes(today)
  const streak = getCurrentStreak(habit.log, today, habit.frequency)
  const upcomingBonus = isDoneToday ? 0 : (STREAK_BONUSES[streak + 1] ?? 0)

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-line p-3.5 transition-colors duration-150 hover:border-line-strong">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-muted text-ink-muted">
          <Icon size={17} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink" title={habit.title}>
            {habit.title}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-ink-subtle tabular">
            <span className="inline-flex items-center gap-1">
              <Flame size={12} aria-hidden="true" className={cn(streak > 0 && 'text-orange-500')} />
              {streak}-day streak
            </span>
            {!isDoneToday && (
              <span className="font-medium text-xp-600 dark:text-xp-400">
                {upcomingBonus ? `+${HABIT_CHECK_IN_XP + upcomingBonus} XP · ${streak + 1}-day bonus` : `+${HABIT_CHECK_IN_XP} XP`}
              </span>
            )}
          </p>
        </div>
      </div>
      <div className="flex items-end justify-between gap-2">
        <WeekDots log={habit.log} days={days} today={today} />
        <button
          type="button"
          onClick={() => onToggle(habit.id, today)}
          aria-pressed={isDoneToday}
          aria-label={isDoneToday ? `Undo today’s check-in for ${habit.title}` : `Check in ${habit.title} for today`}
          className={cn(
            'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-[background-color,color,border-color,transform] duration-150 active:scale-95',
            isDoneToday
              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 ring-inset hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/25'
              : 'border border-line bg-surface text-ink shadow-card hover:border-line-strong hover:bg-surface-hover',
          )}
        >
          <Check size={14} aria-hidden="true" className={cn(isDoneToday && 'motion-safe:animate-pop')} />
          {isDoneToday ? 'Done' : 'Check in'}
        </button>
      </div>
    </li>
  )
}

export function HabitsCard({ className }) {
  const habits = useHabits()
  const { toggleHabitCheckIn } = useAppActions()
  const { today, habitsDoneToday } = useDashboardData()
  const days = lastNDays(today, 7)

  return (
    <Card className={className} aria-labelledby="habits-title">
      <CardHeader
        icon={Repeat}
        title="Habits"
        titleId="habits-title"
        meta={habits.length > 0 ? `${habitsDoneToday} of ${habits.length} today` : undefined}
        action={<CardLink to="/habits">Habit tracker</CardLink>}
      />
      {habits.length > 0 ? (
        <ul className="grid grid-cols-1 gap-3 px-5 pb-5 sm:grid-cols-2">
          {habits.map((habit) => (
            <HabitRow key={habit.id} habit={habit} today={today} days={days} onToggle={toggleHabitCheckIn} />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Repeat}
          title="No habits yet"
          description="Daily habits with streaks and XP arrive with the Habit Tracker in Phase 4."
          className="pt-2 pb-8"
        />
      )}
    </Card>
  )
}
