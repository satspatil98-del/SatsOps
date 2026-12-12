import { useState } from 'react'
import { Flame } from 'lucide-react'
import { AddMenu } from '../../../components/capture/AddMenu.jsx'
import { CaptureDialog } from '../../../components/capture/CaptureDialog.jsx'
import { TaskDialog } from '../../../components/tasks/TaskDialog.jsx'
import { EventDialog } from '../../../components/timetable/EventDialog.jsx'
import { FixedEventDialog } from '../../../components/timetable/FixedEventDialog.jsx'
import { cn } from '../../../lib/cn.js'
import { formatLongDate, getDayPeriod, timeToMinutes } from '../../../lib/dates.js'
import { getCurrentStreak } from '../../../lib/streaks.js'
import { useHabits, useProfile } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'
import { ActivityRings } from './ActivityRings.jsx'
import { LevelStrip } from './LevelStrip.jsx'

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

function buildSummary({ taskStats, timeline, nowMinutes }) {
  const ahead = timeline.filter((item) => item.kind !== 'task' && timeToMinutes(item.endTime) > nowMinutes)
  const examsAhead = ahead.filter((item) => item.kind === 'event' && item.eventType === 'exam').length
  const commitmentsAhead = ahead.length - examsAhead

  const parts = []
  if (taskStats.remaining > 0) parts.push(`${plural(taskStats.remaining, 'task')} left`)
  if (examsAhead > 0) parts.push(plural(examsAhead, 'exam'))
  if (commitmentsAhead > 0) parts.push(`${plural(commitmentsAhead, 'fixed commitment')} still ahead`)

  if (taskStats.total > 0 && taskStats.remaining === 0 && examsAhead === 0) {
    return 'Everything on today’s list is done. Enjoy the rest of your day.'
  }
  if (parts.length === 0) return 'A clear day. A good time to get ahead on something.'
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]
  return `You have ${list} today.`
}

function LegendRow({ dotClass, label, value }) {
  return (
    <li className="flex items-center gap-2.5">
      <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', dotClass)} />
      <span className="text-ink-muted">{label}</span>
      <span className="ml-auto pl-3 font-semibold text-ink tabular">{value}</span>
    </li>
  )
}

/**
 * The top of the dashboard: greeting, what's left today, the activity rings
 * (tasks and habits), and level progress. Glass over the sky backdrop.
 */
export function TodayHero() {
  const profile = useProfile()
  const habits = useHabits()
  const data = useDashboardData()
  const { progress, today } = data
  const [openDialog, setOpenDialog] = useState(null)
  const closeDialog = () => setOpenDialog(null)
  const firstName = profile.name.split(' ')[0]
  const bestStreak = Math.max(0, ...habits.map((habit) => getCurrentStreak(habit.log, today, habit.frequency)))

  return (
    <section
      aria-labelledby="dashboard-title"
      className="relative overflow-hidden rounded-xl border border-white/80 bg-surface/70 shadow-raised backdrop-blur-xl motion-safe:animate-fade-in-up dark:border-white/[0.07] dark:bg-surface/60"
    >
      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-10 lg:px-8 lg:pt-7">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-ink-subtle">{formatLongDate(today)}</p>
          <h1 id="dashboard-title" className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-[30px] sm:leading-9">
            {firstName ? `Good ${getDayPeriod(data.now)}, ${firstName}` : `Good ${getDayPeriod(data.now)}`}
          </h1>
          <p className="mt-2 max-w-xl text-[14.5px] text-ink-muted">{buildSummary(data)}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <AddMenu types={['task', 'event', 'class']} onSelect={setOpenDialog} />
          </div>
        </div>

        <div className="flex items-center gap-5 sm:gap-7">
          <ActivityRings progress={progress} size={124} />
          <ul className="min-w-0 flex-1 space-y-2.5 text-[13px] sm:max-w-60 lg:w-48 lg:flex-none">
            <LegendRow dotClass="bg-brand-500" label="Tasks" value={`${progress.tasksDone} of ${progress.tasksTotal}`} />
            <LegendRow dotClass="bg-emerald-500" label="Habits" value={`${progress.habitsDone} of ${progress.habitsTotal}`} />
            <li className="flex items-center gap-2.5 border-t border-line pt-2.5">
              <Flame size={14} aria-hidden="true" className={cn('-ml-0.5 shrink-0', bestStreak > 0 ? 'text-orange-500' : 'text-ink-subtle')} />
              <span className="text-ink-muted">Best streak</span>
              <span className="ml-auto pl-3 font-semibold text-ink tabular">{plural(bestStreak, 'day')}</span>
            </li>
          </ul>
        </div>
      </div>

      <LevelStrip today={today} className="border-t border-line/80 bg-surface/50 px-5 py-4 sm:px-6 lg:px-8" />

      <TaskDialog isOpen={openDialog === 'task'} onClose={closeDialog} defaults={{ dueDate: today }} />
      <EventDialog isOpen={openDialog === 'event'} defaultDate={today} onClose={closeDialog} />
      <FixedEventDialog isOpen={openDialog === 'class'} onClose={closeDialog} />
      <CaptureDialog
        isOpen={openDialog === 'photo' || openDialog === 'file'}
        mode={openDialog === 'file' ? 'file' : 'photo'}
        onClose={closeDialog}
      />
    </section>
  )
}
