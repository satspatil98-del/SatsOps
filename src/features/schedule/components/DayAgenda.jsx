import { useId } from 'react'
import { CalendarCheck } from 'lucide-react'
import { NowMarker } from '../../../components/timetable/NowMarker.jsx'
import { TaskRow } from '../../../components/tasks/TaskRow.jsx'
import { Card } from '../../../components/ui/Card.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { cn } from '../../../lib/cn.js'
import { formatDayLabel, formatDaySummary } from '../../../lib/calendar.js'
import { getTimelineStatus } from '../../../lib/schedule.js'
import { taskKey } from '../../../lib/tasks.js'
import { AgendaItem } from './AgendaItem.jsx'
import { AllDayEvents } from './AllDayEvents.jsx'
import { DateBadge } from './DateBadge.jsx'
import { FreeTimeRow } from './FreeTimeRow.jsx'

/** Where the "now" line goes on today: before the first entry still to come, unless something is on now. */
function getNowMarkerIndex(entries, statuses) {
  if (statuses.includes('current')) return -1
  const index = entries.findIndex((entry, i) => entry.type === 'free' || statuses[i] !== 'past')
  return index === -1 ? entries.length : index
}

/**
 * One day: all-day events, tasks due without a planned time, then classes,
 * events and task blocks in time order with free time in between.
 */
export function DayAgenda({ dateKey, today, nowMinutes, plan, onOpenItem, onOpenEvent, onEditTask, onToggleTask, action, className }) {
  const titleId = useId()
  const { agenda, entries, summary } = plan
  const isToday = dateKey === today
  const statuses = entries.map((entry) => (entry.type === 'item' && isToday ? getTimelineStatus(entry.item, nowMinutes) : 'upcoming'))
  const markerIndex = isToday ? getNowMarkerIndex(entries, statuses) : -1
  const isEmpty = entries.length === 0 && agenda.allDay.length === 0 && agenda.dueTasks.length === 0

  return (
    <Card className={cn('flex flex-col', className)} aria-labelledby={titleId}>
      <header className="flex items-center gap-3 px-4 pt-4 pb-3 sm:px-5">
        <DateBadge dateKey={dateKey} isToday={isToday} />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-[15px] leading-5 font-semibold text-ink">
            {formatDayLabel(dateKey)}
            {isToday && <span className="sr-only">, today</span>}
          </h2>
          <p className="mt-0.5 text-[12.5px] text-ink-subtle tabular">
            {isToday && <span className="font-medium text-brand-600 dark:text-brand-300">Today · </span>}
            {formatDaySummary(summary)}
          </p>
        </div>
        {action}
      </header>

      {isEmpty ? (
        <EmptyState
          icon={CalendarCheck}
          title="Nothing planned"
          description="Classes, exams, events and tasks due on this day will appear here."
        />
      ) : (
        <div className="space-y-4 px-3 pb-4 sm:px-4">
          <AllDayEvents events={agenda.allDay} onOpen={onOpenEvent} className="px-1" />

          {agenda.dueTasks.length > 0 && (
            <section aria-label={isToday ? 'Due today' : 'Due this day'}>
              <h3 className="px-2 pb-1 text-[11.5px] font-semibold tracking-wide text-ink-subtle uppercase">
                {isToday ? 'Due today' : 'Due'} · {agenda.dueTasks.length}
              </h3>
              <ul>
                {agenda.dueTasks.map((task) => (
                  <TaskRow key={taskKey(task)} task={task} today={today} onToggle={onToggleTask} onEdit={onEditTask} />
                ))}
              </ul>
            </section>
          )}

          {entries.length > 0 && (
            <ol aria-label="Timeline">
              {entries.map((entry, index) => (
                <EntryWithMarker key={entry.key} showMarker={index === markerIndex} nowMinutes={nowMinutes}>
                  {entry.type === 'free' ? (
                    <FreeTimeRow slot={entry.slot} />
                  ) : (
                    <AgendaItem item={entry.item} status={statuses[index]} onOpen={onOpenItem} onToggleTask={onToggleTask} />
                  )}
                </EntryWithMarker>
              ))}
              {markerIndex === entries.length && <NowMarker nowMinutes={nowMinutes} />}
            </ol>
          )}
        </div>
      )}
    </Card>
  )
}

function EntryWithMarker({ showMarker, nowMinutes, children }) {
  return (
    <>
      {showMarker && <NowMarker nowMinutes={nowMinutes} />}
      {children}
    </>
  )
}
