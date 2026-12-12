import { useId } from 'react'
import { AlertTriangle } from 'lucide-react'
import { buildRevisionDates } from '../../lib/capture.js'
import { cn } from '../../lib/cn.js'
import { formatShortDate } from '../../lib/dates.js'
import { PriorityPicker } from '../tasks/PriorityPicker.jsx'
import { Field, TextInput } from '../ui/FormControls.jsx'
import { SegmentedControl } from '../ui/SegmentedControl.jsx'
import { describeEvent } from './captureDrafts.js'
import { ImportStatusBadge } from './ImportStatusBadge.jsx'

const TYPE_OPTIONS = [
  { value: 'exam', label: 'Exam' },
  { value: 'event', label: 'Event' },
  { value: 'task', label: 'Task' },
]

function FlagNote({ flags }) {
  if (!flags.length) return null
  return (
    <ul className="mt-1.5 space-y-1">
      {flags.map((flag) => (
        <li key={flag.code} className="flex items-start gap-1.5 text-[12.5px] text-orange-700 dark:text-orange-300">
          <AlertTriangle size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
          {flag.message}
        </li>
      ))}
    </ul>
  )
}

/** One detected item, fully editable before saving. */
export function ReviewItem({ draft, index, today, errors = {}, onChange }) {
  const baseId = useId()
  const id = (name) => `${baseId}-${name}`
  const set = (patch) => onChange({ ...draft, ...patch })
  const FLAG_FIELD = { date: 'date', startTime: 'time', endTime: 'time' }
  // Editing a field the user was warned about clears that warning.
  const field = (name) => (event) =>
    set({ [name]: event.target.value, flags: draft.flags.filter((flag) => flag.field !== FLAG_FIELD[name]) })
  const revisionDates = draft.type === 'exam' ? buildRevisionDates(draft.date, today) : []
  const isTimed = draft.type !== 'task'

  return (
    <li
      className={cn(
        'rounded-xl border p-4 transition-colors duration-150',
        draft.isIncluded ? 'border-line bg-surface' : 'border-dashed border-line bg-surface-muted/50',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] font-medium text-ink">
            <input
              type="checkbox"
              checked={draft.isIncluded}
              onChange={(event) => set({ isIncluded: event.target.checked })}
              className="size-4 cursor-pointer rounded accent-brand-600"
            />
            Item {index + 1}
            {!draft.isIncluded && <span className="font-normal text-ink-subtle">· skipped</span>}
          </label>
          {draft.status && draft.status !== 'new' && <ImportStatusBadge status={draft.status} />}
        </div>
        <SegmentedControl
          label={`Type of item ${index + 1}`}
          options={TYPE_OPTIONS}
          value={draft.type}
          onChange={(type) => set({ type, includeRevision: type === 'exam' && buildRevisionDates(draft.date, today).length > 0 })}
        />
      </div>

      {draft.status === 'changed' && draft.previous && (
        <p className="mt-2 text-[12.5px] text-ink-subtle tabular">
          Was: {describeEvent(draft.previous)}
          {draft.previous.linkedTaskIds?.length > 0 && draft.previous.date !== draft.date && '. Its revision tasks move with it.'}
        </p>
      )}

      {draft.isIncluded && (
        <div className="mt-4 space-y-4">
          <Field label="Title" htmlFor={id('title')} error={errors.title}>
            <TextInput id={id('title')} value={draft.title} onChange={field('title')} error={errors.title} maxLength={200} />
          </Field>

          <div className={cn('grid grid-cols-1 gap-4', isTimed ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
            <Field label={draft.type === 'task' ? 'Due date' : 'Date'} htmlFor={id('date')} error={errors.date}>
              <TextInput id={id('date')} type="date" value={draft.date} onChange={field('date')} error={errors.date} />
            </Field>
            {isTimed ? (
              <>
                <Field label="Starts" htmlFor={id('start')} error={errors.startTime} optional>
                  <TextInput id={id('start')} type="time" value={draft.startTime} onChange={field('startTime')} error={errors.startTime} />
                </Field>
                <Field label="Ends" htmlFor={id('end')} error={errors.endTime} optional>
                  <TextInput id={id('end')} type="time" value={draft.endTime} onChange={field('endTime')} error={errors.endTime} />
                </Field>
              </>
            ) : (
              <Field label="Category" htmlFor={id('category')}>
                <TextInput id={id('category')} value={draft.category} onChange={field('category')} maxLength={40} />
              </Field>
            )}
          </div>
          <FlagNote flags={draft.flags} />

          {isTimed && (
            <Field label="Location" htmlFor={id('location')} optional>
              <TextInput id={id('location')} value={draft.location} onChange={field('location')} placeholder="e.g. Exam Hall B" maxLength={80} />
            </Field>
          )}

          {draft.type === 'task' && (
            <div>
              <p id={id('priority')} className="mb-1.5 text-[13px] font-medium text-ink">
                Priority
              </p>
              <PriorityPicker value={draft.priority} onChange={(priority) => set({ priority })} labelledBy={id('priority')} />
            </div>
          )}

          {draft.type === 'exam' && draft.status !== 'changed' && (
            <label
              className={cn(
                'flex items-start gap-3 rounded-lg border border-line bg-surface-muted/60 p-3 text-[13px]',
                revisionDates.length ? 'cursor-pointer' : 'opacity-60',
              )}
            >
              <input
                type="checkbox"
                checked={draft.includeRevision && revisionDates.length > 0}
                disabled={revisionDates.length === 0}
                onChange={(event) => set({ includeRevision: event.target.checked })}
                className="mt-0.5 size-4 cursor-pointer rounded accent-brand-600"
              />
              <span>
                <span className="font-medium text-ink">
                  {revisionDates.length
                    ? `Add ${revisionDates.length} revision ${revisionDates.length === 1 ? 'task' : 'tasks'}`
                    : 'Revision tasks'}
                </span>
                <span className="mt-0.5 block text-ink-muted">
                  {revisionDates.length
                    ? `1-hour sessions on ${revisionDates.map((date) => formatShortDate(date).replace(/ \d{4}$/, '')).join(', ')}.`
                    : 'The exam is too soon to plan revision sessions.'}
                </span>
              </span>
            </label>
          )}

          {draft.sourceText && (
            <p className="border-l-2 border-line pl-3 text-[12.5px] leading-5 text-ink-subtle">
              <span className="font-medium text-ink-muted">Found in: </span>“{draft.sourceText.length > 220 ? `${draft.sourceText.slice(0, 220)}…` : draft.sourceText}”
            </p>
          )}
        </div>
      )}
    </li>
  )
}
