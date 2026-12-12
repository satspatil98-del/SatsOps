import { useEffect, useEffectEvent, useRef } from 'react'
import { Card } from '../../../components/ui/Card.jsx'
import { cn } from '../../../lib/cn.js'
import { describeTimelineItem, formatDayLabel, formatHourLabel, getHourRange, getWeekDates, layoutLanes } from '../../../lib/calendar.js'
import { formatTime, formatWeekdayShort, parseDateKey, timeToMinutes } from '../../../lib/dates.js'
import { getTimelineStatus } from '../../../lib/schedule.js'
import { getEventBlockStyle, getItemBlockStyle } from '../../../components/timetable/calendarStyles.js'

const HOUR_HEIGHT = 48
const COLUMNS = 'grid grid-cols-[52px_repeat(7,minmax(0,1fr))]'

/**
 * Seven-day time grid for tablets and desktops. Overlapping blocks sit side
 * by side; day headers open the day view.
 */
export function WeekGrid({ date, today, nowMinutes, getDayPlan, dayStart, dayEnd, onOpenItem, onOpenEvent, onOpenDay }) {
  const scrollRef = useRef(null)
  const dates = getWeekDates(date)
  const weekStart = dates[0]
  const plans = dates.map((dateKey) => getDayPlan(dateKey))
  const { startHour, endHour } = getHourRange(
    plans.flatMap((plan) => plan.agenda.timed),
    { dayStart, dayEnd },
  )
  const hours = Array.from({ length: endHour - startHour }, (_, index) => startHour + index)
  const toTop = (minutes) => ((minutes - startHour * 60) * HOUR_HEIGHT) / 60
  const hasAllDayRow = plans.some((plan) => plan.agenda.allDay.length > 0 || plan.summary.dueCount > 0)
  const todayIndex = dates.indexOf(today)
  const showNowLine = todayIndex !== -1 && nowMinutes >= startHour * 60 && nowMinutes <= endHour * 60

  // Open each week scrolled to now (this week) or to the first commitment.
  const firstStart = Math.min(...plans.flatMap((plan) => plan.agenda.timed.map((item) => timeToMinutes(item.startTime))), timeToMinutes(dayStart))
  const scrollToStart = useEffectEvent(() => {
    if (!scrollRef.current) return
    scrollRef.current.scrollTop = Math.max(0, toTop(todayIndex !== -1 ? nowMinutes : firstStart) - HOUR_HEIGHT)
  })
  useEffect(() => {
    scrollToStart()
  }, [weekStart])

  return (
    <Card className="overflow-hidden" aria-label="Week">
      <div className={cn(COLUMNS, 'border-b border-line')}>
        <span aria-hidden="true" />
        {dates.map((dateKey) => {
          const isToday = dateKey === today
          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => onOpenDay(dateKey)}
              aria-label={`Open ${formatDayLabel(dateKey)}${isToday ? ', today' : ''}`}
              className="flex flex-col items-center gap-1 border-l border-line py-2 transition-colors duration-150 hover:bg-surface-hover"
            >
              <span className={cn('text-[11px] font-medium tracking-wide uppercase', isToday ? 'text-brand-600 dark:text-brand-300' : 'text-ink-subtle')}>
                {formatWeekdayShort(dateKey)}
              </span>
              <span
                className={cn(
                  'grid size-7 place-items-center rounded-full text-[15px] font-semibold tabular',
                  isToday ? 'bg-brand-600 text-white' : 'text-ink',
                )}
              >
                {parseDateKey(dateKey).getDate()}
              </span>
            </button>
          )
        })}
      </div>

      {hasAllDayRow && (
        <div className={cn(COLUMNS, 'border-b border-line')}>
          <span className="py-1.5 pr-2 text-right text-[10.5px] leading-5 text-ink-subtle">All day</span>
          {plans.map((plan, index) => (
            <div key={dates[index]} className="flex min-w-0 flex-col gap-1 border-l border-line p-1">
              {plan.agenda.allDay.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => onOpenEvent(event)}
                  aria-label={`${event.title}, all day, ${event.type === 'exam' ? 'Exam' : 'Event'}`}
                  className={cn('truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium text-ink', getEventBlockStyle(event))}
                >
                  {event.title}
                </button>
              ))}
              {plan.summary.dueCount > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenDay(dates[index])}
                  aria-label={`${plan.summary.dueCount} ${plan.summary.dueCount === 1 ? 'task' : 'tasks'} due on ${formatDayLabel(dates[index])}`}
                  className="truncate rounded bg-orange-50 px-1.5 py-0.5 text-left text-[11px] font-medium text-orange-700 hover:bg-orange-100 dark:bg-orange-500/10 dark:text-orange-300 dark:hover:bg-orange-500/15"
                >
                  {plan.summary.dueCount} due
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div ref={scrollRef} className="max-h-[min(64vh,620px)] overflow-y-auto overscroll-contain">
        <div className={cn(COLUMNS, 'relative')} style={{ height: hours.length * HOUR_HEIGHT }}>
          <div aria-hidden="true" className="relative">
            {hours.map((hour) => (
              <span key={hour} className="absolute right-2 -translate-y-1/2 text-[10.5px] text-ink-subtle tabular" style={{ top: toTop(hour * 60) }}>
                {hour === startHour ? '' : formatHourLabel(hour)}
              </span>
            ))}
          </div>

          {/* Hour lines across all seven days. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 left-[52px]">
            {hours.slice(1).map((hour) => (
              <span key={hour} className="absolute inset-x-0 border-t border-line" style={{ top: toTop(hour * 60) }} />
            ))}
          </div>

          {plans.map((plan, index) => {
            const isToday = index === todayIndex
            return (
              <div key={dates[index]} className={cn('relative border-l border-line', isToday && 'bg-brand-50/40 dark:bg-brand-500/[0.04]')}>
                {layoutLanes(plan.agenda.timed).map((item) => {
                  const top = toTop(timeToMinutes(item.startTime))
                  const height = Math.max(toTop(timeToMinutes(item.endTime)) - top, 20)
                  const isPast = isToday ? getTimelineStatus(item, nowMinutes) === 'past' : dates[index] < today
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenItem(item)}
                      aria-label={describeTimelineItem(item)}
                      title={`${item.title} · ${formatTime(item.startTime)} – ${formatTime(item.endTime)}`}
                      className={cn(
                        'absolute overflow-hidden rounded-md px-1.5 py-1 text-left text-[11px] leading-tight transition-shadow duration-150 hover:z-10 hover:shadow-raised',
                        getItemBlockStyle(item),
                        (isPast || item.isCompleted) && 'opacity-60',
                      )}
                      style={{
                        top: top + 1,
                        height: height - 2,
                        left: `calc(${(item.lane / item.lanes) * 100}% + 2px)`,
                        width: `calc(${100 / item.lanes}% - 4px)`,
                      }}
                    >
                      <span className={cn('block truncate font-semibold text-ink', item.isCompleted && 'line-through')}>{item.title}</span>
                      {height >= 36 && <span className="block truncate text-ink-subtle tabular">{formatTime(item.startTime)}</span>}
                    </button>
                  )
                })}
                {isToday && showNowLine && (
                  <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-brand-500" style={{ top: toTop(nowMinutes) }}>
                    <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-brand-500" />
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </Card>
  )
}
