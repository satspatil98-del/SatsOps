import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { formatDays } from '../../lib/timetableImport.js'
import { FIXED_EVENT_CATEGORIES } from '../../lib/timetable.js'
import { DayPicker } from '../timetable/DayPicker.jsx'
import { Field, SelectInput, TextInput } from '../ui/FormControls.jsx'
import { describeClass, hasErrors } from './captureDrafts.js'
import { ImportStatusBadge } from './ImportStatusBadge.jsx'

const ACTION = { new: 'Add', changed: 'Update', removed: 'Remove' }

/** One weekly class found in an upload: add it, update the saved one, or remove a missing one. */
export function ClassReviewItem({ draft, errors = {}, onChange }) {
  const baseId = useId()
  const id = (name) => `${baseId}-${name}`
  const [isEditing, setIsEditing] = useState(false)
  const set = (patch) => onChange({ ...draft, ...patch })
  const field = (name) => (event) => set({ [name]: event.target.value })
  const isRemoval = draft.status === 'removed'
  const showFields = draft.isIncluded && !isRemoval && (isEditing || hasErrors(errors))
  const keptDays = isRemoval ? (draft.remainingDays ?? []) : []

  return (
    <li
      className={cn(
        'rounded-xl border p-3.5 transition-colors duration-150',
        draft.isIncluded ? 'border-line bg-surface' : 'border-dashed border-line bg-surface-muted/50',
      )}
    >
      <div className="flex items-start gap-3">
        <input
          id={id('include')}
          type="checkbox"
          checked={draft.isIncluded}
          onChange={(event) => set({ isIncluded: event.target.checked })}
          aria-label={`${ACTION[draft.status] ?? 'Add'} ${draft.title}`}
          className="mt-0.5 size-4 shrink-0 cursor-pointer rounded accent-brand-600"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <label htmlFor={id('include')} className={cn('cursor-pointer text-sm font-medium', isRemoval && draft.isIncluded ? 'text-ink-muted line-through' : 'text-ink')}>
              {draft.title || 'Untitled class'}
            </label>
            <ImportStatusBadge status={draft.status} />
          </div>
          <p className="mt-0.5 text-[12.5px] text-ink-muted tabular">{describeClass(draft)}</p>
          {draft.status === 'changed' && draft.previous && (
            <p className="mt-0.5 text-[12.5px] text-ink-subtle tabular">Was: {describeClass(draft.previous)}</p>
          )}
          {isRemoval && (
            <p className="mt-0.5 text-[12.5px] text-ink-subtle">
              {keptDays.length
                ? `Stays on ${formatDays(keptDays)}, which this upload doesn’t cover.`
                : 'It will be removed from your timetable.'}
            </p>
          )}
        </div>
        {draft.isIncluded && !isRemoval && (
          <button
            type="button"
            aria-expanded={showFields}
            aria-controls={id('fields')}
            aria-label={`Edit ${draft.title}`}
            onClick={() => setIsEditing((value) => !value)}
            className="-my-1 inline-flex h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-[12.5px] font-medium text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink sm:h-8"
          >
            Edit
            <ChevronDown size={16} aria-hidden="true" className={cn('transition-transform duration-150', showFields && 'rotate-180')} />
          </button>
        )}
      </div>

      {showFields && (
        <div id={id('fields')} className="mt-4 space-y-4 border-t border-line pt-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_10rem]">
            <Field label="Name" htmlFor={id('title')} error={errors.title}>
              <TextInput id={id('title')} value={draft.title} onChange={field('title')} error={errors.title} maxLength={120} />
            </Field>
            <Field label="Type" htmlFor={id('category')}>
              <SelectInput id={id('category')} value={draft.category} onChange={field('category')} options={FIXED_EVENT_CATEGORIES} />
            </Field>
          </div>
          <div>
            <p id={id('days')} className="mb-1.5 text-[13px] font-medium text-ink">
              Repeats on
            </p>
            <DayPicker value={draft.daysOfWeek} onChange={(daysOfWeek) => set({ daysOfWeek })} labelledBy={id('days')} size="sm" />
            {errors.daysOfWeek && <p className="mt-1.5 text-[12.5px] text-rose-600 dark:text-rose-400">{errors.daysOfWeek}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Starts" htmlFor={id('start')} error={errors.startTime}>
              <TextInput id={id('start')} type="time" value={draft.startTime} onChange={field('startTime')} error={errors.startTime} />
            </Field>
            <Field label="Ends" htmlFor={id('end')} error={errors.endTime}>
              <TextInput id={id('end')} type="time" value={draft.endTime} onChange={field('endTime')} error={errors.endTime} />
            </Field>
            <Field label="Location" htmlFor={id('location')} optional className="col-span-2 sm:col-span-1">
              <TextInput id={id('location')} value={draft.location} onChange={field('location')} maxLength={80} />
            </Field>
          </div>
        </div>
      )}
    </li>
  )
}
