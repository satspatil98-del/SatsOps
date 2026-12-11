import { ProgressBar } from '../ui/ProgressBar.jsx'

/** Level progress bar with "385 / 500 XP" and "115 XP to Level 10" labels. */
export function XpBar({ level, xpIntoLevel, xpForNextLevel, xpRemaining, progress, compact = false }) {
  if (compact) {
    return <ProgressBar value={progress} tone="xp" size="sm" label={`Level ${level} progress`} />
  }

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3 text-[13px]">
        <span className="font-medium text-ink tabular">
          {xpIntoLevel.toLocaleString('en-IN')}
          <span className="text-ink-subtle"> / {xpForNextLevel.toLocaleString('en-IN')} XP</span>
        </span>
        <span className="text-ink-subtle tabular">
          {xpRemaining.toLocaleString('en-IN')} XP to Level {level + 1}
        </span>
      </div>
      <ProgressBar value={progress} tone="xp" size="lg" label={`Level ${level} progress`} />
    </div>
  )
}
