import { CalendarDays, Coffee, Gauge, GraduationCap, Keyboard, ListChecks, Lock, Target } from 'lucide-react'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { cn } from '../../../lib/cn.js'
import { formatDuration, formatShortDate, formatTime } from '../../../lib/dates.js'
import { formatCountdown } from '../../../lib/timetable.js'

const STAT_TONES = {
  brand: 'bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300',
  rose: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300',
  orange: 'bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-300',
  sky: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300',
  fuchsia: 'bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-500/10 dark:text-fuchsia-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300',
}

function Stat({ icon: Icon, tone, label, value }) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg bg-surface-muted/70 px-3 py-2.5">
      <span className={cn('grid size-7 shrink-0 place-items-center rounded-md', STAT_TONES[tone])}>
        <Icon size={14} aria-hidden="true" />
      </span>
      <dl className="min-w-0">
        <dt className="truncate text-[11.5px] text-ink-subtle">{label}</dt>
        <dd className="text-[15px] leading-5 font-semibold text-ink tabular">{value}</dd>
      </dl>
    </div>
  )
}

const SHORTCUTS = [
  ['T', 'Today'],
  ['← →', 'Previous, next'],
  ['D W M', 'Day, week, month'],
]

/** Counts for the selected day, the next exam and (on desktop) the keyboard shortcuts. */
export function DaySummary({ summary, nextExam, today, onOpenEvent, className }) {
  return (
    <Card className={cn('flex flex-col self-start', className)} aria-labelledby="day-summary-title">
      <CardHeader icon={Gauge} title="At a glance" titleId="day-summary-title" />
      <div className="grid grid-cols-2 gap-2 px-4">
        <Stat icon={Lock} tone="brand" label="Classes" value={summary.classCount} />
        <Stat icon={GraduationCap} tone="rose" label="Exams" value={summary.examCount} />
        <Stat icon={CalendarDays} tone="fuchsia" label="Events" value={summary.eventCount} />
        <Stat icon={ListChecks} tone="orange" label="Open tasks" value={summary.taskCount} />
        <Stat icon={Target} tone="sky" label="Focus time" value={formatDuration(summary.focusMinutes)} />
        <Stat icon={Coffee} tone="emerald" label="Free time" value={formatDuration(summary.freeMinutes)} />
      </div>

      <div className="p-4">
        {nextExam ? (
          <button
            type="button"
            onClick={() => onOpenEvent(nextExam)}
            className="flex w-full items-center gap-3 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2.5 text-left transition-colors duration-150 hover:bg-rose-50 dark:border-rose-500/25 dark:bg-rose-500/10 dark:hover:bg-rose-500/15"
          >
            <GraduationCap size={18} aria-hidden="true" className="shrink-0 text-rose-600 dark:text-rose-400" />
            <span className="min-w-0 flex-1">
              <span className="block text-[11.5px] font-medium text-rose-700 dark:text-rose-300">Next exam · {formatCountdown(nextExam.date, today)}</span>
              <span className="block truncate text-[13.5px] font-semibold text-ink">{nextExam.title}</span>
              <span className="block text-[12px] text-ink-subtle">
                {formatShortDate(nextExam.date)}
                {nextExam.startTime && `, ${formatTime(nextExam.startTime)}`}
              </span>
            </span>
          </button>
        ) : (
          <p className="rounded-lg bg-surface-muted/70 px-3 py-2.5 text-[12.5px] text-ink-subtle">No exams coming up.</p>
        )}
      </div>

      <div className="hidden border-t border-line px-4 py-3 [@media(hover:hover)]:block">
        <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-ink-subtle">
          <Keyboard size={13} aria-hidden="true" /> Keyboard shortcuts
        </p>
        <dl className="mt-2 space-y-1.5">
          {SHORTCUTS.map(([keys, label]) => (
            <div key={keys} className="flex items-center justify-between gap-3 text-[12px]">
              <dt className="flex gap-1">
                {keys.split(' ').map((key) => (
                  <kbd key={key} className="min-w-5 rounded border border-line bg-surface-muted px-1 text-center font-sans text-[11px] text-ink-muted">
                    {key}
                  </kbd>
                ))}
              </dt>
              <dd className="text-ink-subtle">{label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  )
}
