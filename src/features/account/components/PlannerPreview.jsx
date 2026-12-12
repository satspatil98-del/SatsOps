import { CATEGORY_STYLES } from '../../../components/timetable/timetableStyles.js'
import { ProgressBar } from '../../../components/ui/ProgressBar.jsx'
import { cn } from '../../../lib/cn.js'

const PREVIEW_ITEMS = [
  { title: 'Corporate Strategy', meta: '9:00 am – 10:30 am · Room 204', category: 'class' },
  { title: '1h 30m free', meta: 'Revise for the analytics quiz', isFree: true },
  { title: 'Financial Modelling Lab', meta: '2:00 pm – 4:00 pm · Computer Lab 1', category: 'lab' },
  { title: 'Football practice', meta: '5:00 pm – 6:30 pm · College ground', category: 'sport' },
]

/** A decorative glimpse of a planned day for the sign-in screen (hidden from screen readers). */
export function PlannerPreview({ className }) {
  return (
    <div aria-hidden="true" className={cn('rounded-2xl border border-line bg-surface p-4 shadow-raised', className)}>
      <div className="flex items-baseline justify-between">
        <p className="text-[13px] font-semibold text-ink">Today</p>
        <p className="text-[12px] text-ink-subtle">Quiz in 3 days</p>
      </div>
      <ul className="mt-3 space-y-2">
        {PREVIEW_ITEMS.map((item) => (
          <li
            key={item.title}
            className={cn(
              'rounded-lg px-3 py-2',
              item.isFree
                ? 'border border-dashed border-line-strong text-ink-muted'
                : cn('border-l-[3px]', CATEGORY_STYLES[item.category]),
            )}
          >
            <p className={cn('text-[13px] font-medium', item.isFree ? 'text-ink-muted' : 'text-ink')}>{item.title}</p>
            <p className="text-[12px] text-ink-subtle">{item.meta}</p>
          </li>
        ))}
      </ul>
      <div className="mt-4 border-t border-line pt-3">
        <div className="mb-1.5 flex justify-between text-[12px]">
          <span className="font-medium text-ink">Level 6 · Operator</span>
          <span className="text-ink-subtle tabular">130 XP to Level 7</span>
        </div>
        <ProgressBar value={0.62} tone="xp" size="sm" label="Sample level progress" />
      </div>
    </div>
  )
}
