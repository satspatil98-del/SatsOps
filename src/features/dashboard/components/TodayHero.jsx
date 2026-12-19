import { useState } from 'react'
import { CalendarClock, Coffee, Flame } from 'lucide-react'
import { AddMenu } from '../../../components/capture/AddMenu.jsx'
import { CaptureDialog } from '../../../components/capture/CaptureDialog.jsx'
import { TaskDialog } from '../../../components/tasks/TaskDialog.jsx'
import { EventDialog } from '../../../components/timetable/EventDialog.jsx'
import { FixedEventDialog } from '../../../components/timetable/FixedEventDialog.jsx'
import { cn } from '../../../lib/cn.js'
import { formatDuration, formatLongDate, getDayPeriod, timeToMinutes } from '../../../lib/dates.js'
import { getSkyPeriod } from '../../../lib/sky.js'
import { getCurrentStreak } from '../../../lib/streaks.js'
import { useHabits, useProfile } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'
import { ActivityRings } from './ActivityRings.jsx'
import { LevelStrip } from './LevelStrip.jsx'
import { SkyScene } from './SkyScene.jsx'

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
      <span className="min-w-0 truncate text-ink-muted">{label}</span>
      <span className="ml-auto pl-3 font-semibold whitespace-nowrap text-ink tabular">{value}</span>
    </li>
  )
}

/** A legend row led by an icon instead of a ring colour. */
function IconRow({ icon: Icon, iconClass, label, value, className }) {
  return (
    <li className={cn('flex items-center gap-2.5', className)}>
      <Icon size={14} aria-hidden="true" className={cn('-ml-0.5 shrink-0', iconClass)} />
      <span className="min-w-0 truncate text-ink-muted">{label}</span>
      <span className="ml-auto pl-3 font-semibold whitespace-nowrap text-ink tabular">{value}</span>
    </li>
  )
}

/**
 * The top of the dashboard: greeting, what's left today, the activity rings
 * and level progress. Glass over the sky backdrop. Until the Habit Tracker is
 * built, the rings show tasks only, beside the classes and free time left today.
 */
export function TodayHero() {
  const profile = useProfile()
  const habits = useHabits()
  const data = useDashboardData()
  const { progress, restOfDay, showsHabits, today } = data
  const [openDialog, setOpenDialog] = useState(null)
  const closeDialog = () => setOpenDialog(null)
  const firstName = profile.name.split(' ')[0]
  const bestStreak = Math.max(0, ...habits.map((habit) => getCurrentStreak(habit.log, today, habit.frequency)))
  // After sunset the sky is dark, so the whole card switches to the dark text colours.
  const isDarkSky = ['dusk', 'night'].includes(getSkyPeriod(data.now))

  return (
    <>
      {/* Not overflow-hidden: the Add menu must be free to open past the card's edges, so only the
          sky is clipped. z-10 keeps the open menu above the cards below. */}
      <section
        aria-labelledby="dashboard-title"
        className={cn(
          'relative z-10 rounded-xl border border-white/70 bg-surface shadow-raised motion-safe:animate-fade-in-up dark:border-white/[0.08]',
          isDarkSky && 'dark',
        )}
      >
        <div className="relative">
          <SkyScene now={data.now} className="rounded-t-[11px]" />
          {/* Muted text sits on the sky, so it uses the stronger muted colour. */}
          <div className="relative grid grid-cols-1 gap-6 p-5 pb-14 max-[389px]:px-4 [--app-ink-subtle:var(--app-ink-muted)] sm:p-6 sm:pb-16 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-10 lg:px-8 lg:pt-7 lg:pb-20">
            {/* A soft shadow keeps light text readable where it crosses the moon or a sunset. */}
            <div className="min-w-0 dark:[text-shadow:0_1px_10px_rgb(2_6_23/0.5)]">
              <p className="text-[13px] font-medium text-ink-subtle">{formatLongDate(today)}</p>
              <h1 id="dashboard-title" className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-[30px] sm:leading-9">
                {firstName ? `Good ${getDayPeriod(data.now)}, ${firstName}` : `Good ${getDayPeriod(data.now)}`}
              </h1>
              <p className="mt-2 max-w-xl text-[14.5px] text-ink-muted">{buildSummary(data)}</p>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <AddMenu types={['task', 'event', 'class']} onSelect={setOpenDialog} />
              </div>
            </div>

            {/* Frosted panel, so the rings and numbers stay readable whatever the sky behind them. */}
            <div className="flex items-center gap-4 rounded-xl bg-surface/60 p-3.5 max-[389px]:gap-3 max-[389px]:p-3 ring-1 ring-white/60 backdrop-blur-md sm:gap-7 sm:pr-5 dark:bg-surface/45 dark:ring-white/10">
              <ActivityRings progress={progress} showHabits={showsHabits} size={124} className="max-[359px]:[--rings-size:78px] min-[360px]:max-[389px]:[--rings-size:92px] min-[390px]:max-sm:[--rings-size:104px]" />
              <ul className="min-w-0 flex-1 space-y-2.5 text-[13px] sm:max-w-60 lg:w-48 lg:flex-none">
                <LegendRow dotClass="bg-brand-500" label="Tasks" value={`${progress.tasksDone} of ${progress.tasksTotal}`} />
                {showsHabits ? (
                  <>
                    <LegendRow dotClass="bg-emerald-500" label="Habits" value={`${progress.habitsDone} of ${progress.habitsTotal}`} />
                    <IconRow
                      icon={Flame}
                      iconClass={bestStreak > 0 ? 'text-orange-500' : 'text-ink-subtle'}
                      label="Best streak"
                      value={plural(bestStreak, 'day')}
                      className="border-t border-line pt-2.5"
                    />
                  </>
                ) : (
                  <>
                    <IconRow icon={CalendarClock} iconClass="text-ink-subtle" label="Commitments" value={`${restOfDay.commitmentsLeft} left`} />
                    <IconRow
                      icon={Coffee}
                      iconClass="text-emerald-500"
                      label="Free time"
                      value={restOfDay.freeMinutes > 0 ? formatDuration(restOfDay.freeMinutes) : 'None'}
                      className="border-t border-line pt-2.5"
                    />
                  </>
                )}
              </ul>
            </div>
          </div>
        </div>

        <LevelStrip today={today} className="px-5 pt-1 pb-4 sm:px-6 lg:px-8" />
      </section>

      <TaskDialog isOpen={openDialog === 'task'} onClose={closeDialog} defaults={{ dueDate: today }} />
      <EventDialog isOpen={openDialog === 'event'} defaultDate={today} onClose={closeDialog} />
      <FixedEventDialog isOpen={openDialog === 'class'} onClose={closeDialog} />
      <CaptureDialog
        isOpen={openDialog === 'photo' || openDialog === 'file'}
        mode={openDialog === 'file' ? 'file' : 'photo'}
        onClose={closeDialog}
      />
    </>
  )
}
