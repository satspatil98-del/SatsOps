import { TrendingDown, TrendingUp, Zap } from 'lucide-react'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { cn } from '../../../lib/cn.js'
import { addDays, formatWeekdayInitial, formatWeekdayShort, lastNDays } from '../../../lib/dates.js'
import { xpByDay } from '../../../lib/gamification.js'
import { useXp } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

export function WeeklyXpCard({ className }) {
  const { events } = useXp()
  const { today } = useDashboardData()

  const thisWeek = xpByDay(events, lastNDays(today, 7))
  const lastWeek = xpByDay(events, lastNDays(addDays(today, -7), 7))
  const total = thisWeek.reduce((sum, day) => sum + day.xp, 0)
  const previousTotal = lastWeek.reduce((sum, day) => sum + day.xp, 0)
  const change = previousTotal === 0 ? null : Math.round(((total - previousTotal) / previousTotal) * 100)
  const max = Math.max(1, ...thisWeek.map((day) => day.xp))
  const summary = thisWeek.map((day) => `${formatWeekdayShort(day.dateKey)} ${day.xp} XP`).join(', ')

  return (
    <Card className={cn('flex flex-col', className)} aria-labelledby="weekly-xp-title">
      <CardHeader icon={Zap} title="XP this week" titleId="weekly-xp-title" />
      <div className="flex items-baseline gap-3 px-5">
        <p className="text-[28px] leading-none font-semibold tracking-tight text-ink tabular">
          {total.toLocaleString('en-IN')}
          <span className="ml-1 text-sm font-medium text-ink-subtle">XP</span>
        </p>
        {change !== null && (
          <span
            className={cn(
              'inline-flex items-center gap-1 text-[12.5px] font-medium tabular',
              change >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
            )}
          >
            {change >= 0 ? <TrendingUp size={14} aria-hidden="true" /> : <TrendingDown size={14} aria-hidden="true" />}
            {change >= 0 ? '+' : ''}
            {change}% vs last week
          </span>
        )}
      </div>

      <div role="img" aria-label={`XP earned per day over the last 7 days: ${summary}`} className="flex flex-1 flex-col px-5 pt-6 pb-5">
        <div className="flex min-h-32 flex-1 gap-2 sm:gap-3">
          {thisWeek.map((day) => {
            const isToday = day.dateKey === today
            return (
              <div key={day.dateKey} className="group relative flex flex-1 flex-col items-center justify-end">
                <span className="pointer-events-none absolute -top-1 text-[11px] font-medium text-ink-muted opacity-0 transition-opacity group-hover:opacity-100 tabular">
                  {day.xp}
                </span>
                <div
                  className={cn(
                    'w-full max-w-9 rounded-md transition-[height] duration-700 ease-out',
                    isToday ? 'bg-linear-to-t from-xp-500 to-xp-400' : 'bg-xp-200/80 group-hover:bg-xp-300 dark:bg-xp-500/25 dark:group-hover:bg-xp-500/40',
                  )}
                  style={{ height: `${Math.max(4, (day.xp / max) * 100 * 0.85)}%` }}
                />
              </div>
            )
          })}
        </div>
        <div className="mt-2 flex gap-2 sm:gap-3" aria-hidden="true">
          {thisWeek.map((day) => (
            <span
              key={day.dateKey}
              className={cn('flex-1 text-center text-[11px]', day.dateKey === today ? 'font-semibold text-ink' : 'text-ink-subtle')}
            >
              {formatWeekdayInitial(day.dateKey)}
            </span>
          ))}
        </div>
      </div>
    </Card>
  )
}
