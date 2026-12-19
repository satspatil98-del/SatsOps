import { cn } from '../../../lib/cn.js'

const RINGS = [
  { key: 'tasks', track: 'stroke-brand-100 dark:stroke-brand-500/15', bar: 'stroke-brand-500' },
  { key: 'habits', track: 'stroke-emerald-100 dark:stroke-emerald-500/15', bar: 'stroke-emerald-500' },
]

/**
 * Concentric rings for today: tasks outside, habits inside (only with
 * `showHabits`), with the overall percentage in the middle. `size` is the
 * outer diameter in px; the rings scale with it, so a parent can shrink them
 * by setting `--rings-size`.
 */
export function ActivityRings({ progress, showHabits = true, size = 128, stroke = 11, gap = 4, className }) {
  const { tasksDone, tasksTotal, habitsDone, habitsTotal, value } = progress
  const fractions = {
    tasks: tasksTotal ? tasksDone / tasksTotal : 0,
    habits: habitsTotal ? habitsDone / habitsTotal : 0,
  }
  const percent = Math.round(value * 100)
  const rings = showHabits ? RINGS : RINGS.filter((ring) => ring.key === 'tasks')
  const label = showHabits
    ? `Today ${percent}% done: ${tasksDone} of ${tasksTotal} tasks and ${habitsDone} of ${habitsTotal} habits`
    : `Today ${percent}% done: ${tasksDone} of ${tasksTotal} tasks`

  return (
    <div
      role="img"
      aria-label={label}
      className={cn('relative grid size-[var(--rings-size,var(--rings-default))] shrink-0 place-items-center', className)}
      style={{ '--rings-default': `${size}px` }}
    >
      <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden="true">
        {rings.map((ring, index) => {
          const radius = size / 2 - stroke / 2 - index * (stroke + gap)
          const circumference = 2 * Math.PI * radius
          const fraction = Math.min(1, Math.max(0, fractions[ring.key]))
          return (
            <g key={ring.key} fill="none" strokeWidth={stroke}>
              <circle cx={size / 2} cy={size / 2} r={radius} className={ring.track} />
              {fraction > 0 && (
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - fraction)}
                  className={cn(ring.bar, 'transition-[stroke-dashoffset] duration-700 ease-out')}
                />
              )}
            </g>
          )
        })}
      </svg>
      <p className="relative text-center leading-none" aria-hidden="true">
        <span className="block text-[22px] font-semibold tracking-tight text-ink tabular sm:text-2xl">
          {percent}
          <span className="text-[13px] font-medium text-ink-subtle">%</span>
        </span>
        <span className="mt-1 block text-[11px] font-medium text-ink-subtle">done</span>
      </p>
    </div>
  )
}
