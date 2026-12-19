import { useState } from 'react'
import { CalendarDays, CalendarOff, ChevronDown, GraduationCap, MapPin } from 'lucide-react'
import { PRIORITY_STYLES } from '../../../components/tasks/priorityStyles.js'
import { TaskCheckbox } from '../../../components/tasks/TaskCheckbox.jsx'
import { TaskDialog } from '../../../components/tasks/TaskDialog.jsx'
import { TaskRow } from '../../../components/tasks/TaskRow.jsx'
import { MARKER_DOTS } from '../../../components/timetable/calendarStyles.js'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { CardLink } from '../../../components/ui/CardLink.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { getItemKindLabel } from '../../../lib/calendar.js'
import { cn } from '../../../lib/cn.js'
import { buildDayPlan, DAY_PLAN_PREVIEW, minutesUntil } from '../../../lib/dashboard.js'
import { formatDuration, formatTime } from '../../../lib/dates.js'
import { xpForTask } from '../../../lib/gamification.js'
import { isTaskDone, taskKey } from '../../../lib/tasks.js'
import { useAppActions, useTasks } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

const CATEGORY_ACCENTS = {
  class: 'bg-brand-500',
  lab: 'bg-sky-500',
  session: 'bg-violet-500',
  work: 'bg-slate-500',
  sport: 'bg-emerald-500',
  review: 'bg-orange-500',
  other: 'bg-zinc-400',
}

function accentFor(item) {
  if (item.kind === 'task') return PRIORITY_STYLES[item.priority].dot
  if (item.kind === 'event') return MARKER_DOTS[item.eventType] ?? MARKER_DOTS.event
  return CATEGORY_ACCENTS[item.category] ?? CATEGORY_ACCENTS.other
}

function ItemMeta({ item, task }) {
  if (task) {
    const isDone = isTaskDone(task)
    return (
      <>
        <span className={PRIORITY_STYLES[task.priority].text}>P{task.priority}</span>
        <span aria-hidden="true">·</span>
        <span className="truncate">{task.category}</span>
        <span aria-hidden="true">·</span>
        <span className={cn('font-medium whitespace-nowrap tabular', isDone ? 'text-ink-subtle' : 'text-xp-600 dark:text-xp-400')}>
          {isDone ? `+${xpForTask(task)} earned` : `+${xpForTask(task)} XP`}
        </span>
      </>
    )
  }
  const isExam = item.kind === 'event' && item.eventType === 'exam'
  return (
    <>
      {isExam && <GraduationCap size={12} aria-hidden="true" className="shrink-0 text-rose-600 dark:text-rose-400" />}
      <span className={cn(isExam && 'font-medium text-rose-700 dark:text-rose-300')}>{getItemKindLabel(item)}</span>
      {item.location && (
        <>
          <span aria-hidden="true">·</span>
          <MapPin size={11} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{item.location}</span>
        </>
      )}
    </>
  )
}

/** One timed row: class, exam, event or planned task block. */
function TimedRow({ entry, nowMinutes, onToggle, onEdit }) {
  const { item, task, status, isNext } = entry
  const isDone = task ? isTaskDone(task) : false
  const isPast = status === 'past'
  const isNow = status === 'current' && !isDone

  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-150',
        isNow ? 'bg-brand-50/80 dark:bg-brand-500/10' : 'hover:bg-surface-hover',
        isPast && 'opacity-60',
      )}
    >
      <div className="w-[54px] shrink-0 text-right text-[11.5px] leading-4 tabular">
        <p className="font-medium text-ink-muted">{formatTime(item.startTime)}</p>
        <p className="text-ink-subtle">{formatTime(item.endTime)}</p>
      </div>
      <span aria-hidden="true" className={cn('h-9 w-[3px] shrink-0 rounded-full', accentFor(item))} />
      {task && (
        <TaskCheckbox
          checked={isDone}
          onChange={() => onToggle(task.id, task.occurrenceDate)}
          priority={task.priority}
          label={isDone ? `Mark “${task.title}” as not done` : `Mark “${task.title}” as done`}
        />
      )}
      <div className="min-w-0 flex-1">
        {(isNow || isNext) && (
          <p className="mb-0.5 text-[11px] leading-4 font-semibold tracking-[0.04em] text-brand-700 tabular dark:text-brand-300">
            {isNow ? `Now · until ${formatTime(item.endTime)}` : `Next · in ${formatDuration(minutesUntil(item, nowMinutes))}`}
          </p>
        )}
        {task ? (
          <button
            type="button"
            onClick={() => onEdit(task)}
            className={cn(
              'block max-w-full truncate text-left text-[13.5px] leading-5 font-medium transition-colors duration-150 hover:text-brand-700 dark:hover:text-brand-300',
              isDone ? 'text-ink-subtle line-through decoration-line-strong' : 'text-ink',
            )}
          >
            {task.title}
          </button>
        ) : (
          <p className="truncate text-[13.5px] leading-5 font-medium text-ink">{item.title}</p>
        )}
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-ink-subtle">
          <ItemMeta item={item} task={task} />
        </p>
      </div>
    </li>
  )
}

function ToggleButton({ isOpen, onClick, children, controls }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={isOpen}
      aria-controls={controls}
      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12.5px] font-medium text-ink-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink"
    >
      <ChevronDown size={14} aria-hidden="true" className={cn('transition-transform duration-200', isOpen && 'rotate-180')} />
      {children}
    </button>
  )
}

const plural = (count, word, words = `${word}s`) => `${count} ${count === 1 ? word : words}`

/**
 * Today in one list: what's on now and next (classes, exams and planned
 * tasks, in time order), then tasks for any time today. Finished classes
 * fold away under "Earlier today", and only the next few items show at first.
 */
export function YourDayCard({ className }) {
  const tasks = useTasks()
  const { toggleTask } = useAppActions()
  const { timeline, today, nowMinutes, progress } = useDashboardData()
  const [showEarlier, setShowEarlier] = useState(false)
  const [showAllAhead, setShowAllAhead] = useState(false)
  const [editingTask, setEditingTask] = useState(null)

  const { earlier, ahead, anytime } = buildDayPlan({ timeline, tasks, today, nowMinutes })
  const visibleAhead = showAllAhead ? ahead : ahead.slice(0, DAY_PLAN_PREVIEW)
  const hiddenAhead = ahead.length - visibleAhead.length
  const isEmpty = earlier.length + ahead.length + anytime.length === 0

  return (
    <Card className={cn('flex flex-col', className)} aria-labelledby="your-day-title">
      <CardHeader
        icon={CalendarDays}
        title="Your day"
        titleId="your-day-title"
        meta={progress.tasksTotal > 0 ? `${progress.tasksDone} of ${progress.tasksTotal} tasks done` : undefined}
        action={<CardLink to="/schedule">Schedule</CardLink>}
      />

      {isEmpty ? (
        <EmptyState
          icon={CalendarOff}
          title="Nothing planned today"
          description="Classes, exams and tasks due today appear here. Use Add to put something on your day."
        />
      ) : (
        <div className="px-3 pb-3">
          {earlier.length > 0 && (
            <div className="mb-1">
              <ToggleButton isOpen={showEarlier} onClick={() => setShowEarlier((value) => !value)} controls="your-day-earlier">
                Earlier today · {plural(earlier.length, 'item')}
              </ToggleButton>
              {showEarlier && (
                <ol id="your-day-earlier" aria-label="Earlier today" className="space-y-0.5">
                  {earlier.map((entry) => (
                    <TimedRow key={entry.item.id} entry={entry} nowMinutes={nowMinutes} onToggle={toggleTask} onEdit={setEditingTask} />
                  ))}
                </ol>
              )}
            </div>
          )}

          {ahead.length > 0 && (
            <>
              <ol aria-label="Coming up today" id="your-day-ahead" className="space-y-0.5">
                {visibleAhead.map((entry) => (
                  <TimedRow key={entry.item.id} entry={entry} nowMinutes={nowMinutes} onToggle={toggleTask} onEdit={setEditingTask} />
                ))}
              </ol>
              {ahead.length > DAY_PLAN_PREVIEW && (
                <ToggleButton isOpen={showAllAhead} onClick={() => setShowAllAhead((value) => !value)} controls="your-day-ahead">
                  {showAllAhead ? 'Show less' : `Show ${plural(hiddenAhead, 'more item')} today`}
                </ToggleButton>
              )}
            </>
          )}

          {anytime.length > 0 && (
            <div className={cn(ahead.length + earlier.length > 0 && 'mt-2 border-t border-line pt-3')}>
              <p className="px-2 pb-1 text-[11px] font-semibold tracking-[0.08em] text-ink-subtle uppercase">Any time today</p>
              <ul aria-label="Any time today">
                {anytime.map((task) => (
                  <TaskRow key={taskKey(task)} task={task} today={today} onToggle={toggleTask} onEdit={setEditingTask} />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <TaskDialog isOpen={editingTask !== null} task={editingTask} onClose={() => setEditingTask(null)} />
    </Card>
  )
}
