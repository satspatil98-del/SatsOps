import { ChevronRight } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge.jsx'
import { Card } from '../../../components/ui/Card.jsx'
import { cn } from '../../../lib/cn.js'
import { describeTimelineItem, formatDayLabel, formatDaySummary, getWeekDates } from '../../../lib/calendar.js'
import { formatTime } from '../../../lib/dates.js'
import { AllDayEvents } from './AllDayEvents.jsx'
import { DateBadge } from './DateBadge.jsx'
import { getItemBlockStyle } from '../../../components/timetable/calendarStyles.js'

/** The week as a list of days, for phones. Each day header opens the day view. */
export function WeekAgenda({ date, today, getDayPlan, onOpenItem, onOpenEvent, onOpenDay }) {
  return (
    <Card as="div" className="divide-y divide-line overflow-hidden">
      {getWeekDates(date).map((dateKey) => {
        const { agenda, summary } = getDayPlan(dateKey)
        const isToday = dateKey === today
        return (
          <section key={dateKey} aria-label={formatDayLabel(dateKey)} className={cn(isToday && 'bg-brand-50/30 dark:bg-brand-500/[0.04]')}>
            <h2>
              <button
                type="button"
                onClick={() => onOpenDay(dateKey)}
                aria-label={`Open ${formatDayLabel(dateKey)}${isToday ? ', today' : ''}`}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-surface-hover"
              >
                <DateBadge dateKey={dateKey} isToday={isToday} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                    {formatDayLabel(dateKey)}
                    {isToday && <Badge tone="brand">Today</Badge>}
                  </span>
                  <span className="block truncate text-[12px] font-normal text-ink-subtle tabular">{formatDaySummary(summary)}</span>
                </span>
                <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-ink-subtle" />
              </button>
            </h2>
            {(agenda.allDay.length > 0 || agenda.timed.length > 0) && (
              <div className="space-y-1.5 px-4 pb-3">
                <AllDayEvents events={agenda.allDay} onOpen={onOpenEvent} />
                {agenda.timed.length > 0 && (
                  <ul className="space-y-1">
                    {agenda.timed.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onOpenItem(item)}
                          aria-label={describeTimelineItem(item)}
                          className={cn('flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left', getItemBlockStyle(item), item.isCompleted && 'opacity-60')}
                        >
                          <span className="w-[62px] shrink-0 text-[11.5px] whitespace-nowrap text-ink-muted tabular">{formatTime(item.startTime)}</span>
                          <span className={cn('min-w-0 flex-1 truncate text-[13px] font-medium text-ink', item.isCompleted && 'line-through')}>{item.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        )
      })}
    </Card>
  )
}
