import { BookOpen, Brain, Check, Dumbbell, Flame, MoonStar, Repeat } from 'lucide-react'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { CardLink } from '../../../components/ui/CardLink.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { cn } from '../../../lib/cn.js'
import { HABIT_CHECK_IN_XP, STREAK_BONUSES } from '../../../lib/gamification.js'
import { getCurrentStreak } from '../../../lib/streaks.js'
import { useAppActions, useHabits } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

const HABIT_ICONS = { dumbbell: Dumbbell, book: BookOpen, brain: Brain, moon: MoonStar }

/** One habit as a check-in button: tap to check in for today, tap again to undo. */
function HabitButton({ habit, today, onToggle }) {
  const Icon = HABIT_ICONS[habit.icon] ?? Repeat
  const isDone = habit.log.includes(today)
  const streak = getCurrentStreak(habit.log, today, habit.frequency)
  const reward = HABIT_CHECK_IN_XP + (isDone ? 0 : (STREAK_BONUSES[streak + 1] ?? 0))

  return (
    <li>
      <button
        type="button"
        onClick={() => onToggle(habit.id, today)}
        aria-pressed={isDone}
        aria-label={isDone ? `Undo today’s check-in for ${habit.title}` : `Check in ${habit.title} for today`}
        className={cn(
          'flex h-full w-full items-center gap-3 rounded-lg border p-2.5 text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.98]',
          isDone
            ? 'border-emerald-200 bg-emerald-50/70 hover:bg-emerald-50 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/15'
            : 'border-line bg-surface hover:border-line-strong hover:bg-surface-hover',
        )}
      >
        <span
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-lg transition-colors duration-150',
            isDone ? 'bg-emerald-500 text-white' : 'bg-surface-muted text-ink-muted',
          )}
        >
          {isDone ? <Check size={17} strokeWidth={2.5} aria-hidden="true" className="motion-safe:animate-pop" /> : <Icon size={17} aria-hidden="true" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-ink">{habit.title}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-ink-subtle tabular">
            <Flame size={12} aria-hidden="true" className={cn(streak > 0 && 'text-orange-500')} />
            {streak} {streak === 1 ? 'day' : 'days'}
            {!isDone && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-xp-600 dark:text-xp-400">+{reward} XP</span>
              </>
            )}
          </span>
        </span>
      </button>
    </li>
  )
}

export function HabitsCard({ className }) {
  const habits = useHabits()
  const { toggleHabitCheckIn } = useAppActions()
  const { today, progress } = useDashboardData()

  return (
    <Card className={cn('@container flex flex-col', className)} aria-labelledby="habits-title">
      <CardHeader
        icon={Repeat}
        title="Habits"
        titleId="habits-title"
        meta={habits.length > 0 ? `${progress.habitsDone} of ${progress.habitsTotal} today` : undefined}
        action={<CardLink to="/habits">Habit tracker</CardLink>}
      />
      {habits.length > 0 ? (
        <ul className="grid grid-cols-1 gap-2 px-4 pb-4 @sm:grid-cols-2">
          {habits.map((habit) => (
            <HabitButton key={habit.id} habit={habit} today={today} onToggle={toggleHabitCheckIn} />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Repeat}
          title="No habits yet"
          description="Add a habit in the Habit Tracker to check in here each day and build a streak."
          className="pt-2 pb-8"
        />
      )}
    </Card>
  )
}
