import { cn } from '../../lib/cn.js'

const ICON_TONES = {
  brand: 'bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300',
  success: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300',
  sky: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300',
}

/** Compact KPI tile: icon, big value, label and an optional supporting line or visual. */
export function StatTile({ icon: Icon, tone = 'brand', label, value, detail, visual, className }) {
  return (
    <div className={cn('flex flex-col rounded-xl border border-line bg-surface p-4 shadow-card motion-safe:animate-fade-in-up', className)}>
      <div className="flex items-center gap-2">
        <span className={cn('grid size-6 shrink-0 place-items-center rounded-md', ICON_TONES[tone])}>
          <Icon size={14} aria-hidden="true" />
        </span>
        <p className="truncate text-[13px] font-medium text-ink-muted">{label}</p>
      </div>
      <div className="mt-auto flex items-end justify-between gap-3 pt-4">
        <div className="min-w-0">
          <p className="text-2xl font-semibold tracking-tight text-ink tabular">{value}</p>
          {detail && <p className="mt-0.5 truncate text-[12.5px] text-ink-subtle">{detail}</p>}
        </div>
        {visual && <div className="hidden shrink-0 min-[420px]:block">{visual}</div>}
      </div>
    </div>
  )
}
