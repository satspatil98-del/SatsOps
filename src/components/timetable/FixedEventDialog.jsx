import { useId, useState } from 'react'
import { CalendarOff, Info, Trash2 } from 'lucide-react'
import { Button } from '../ui/Button.jsx'
import { Dialog, DialogBody, DialogFooter } from '../ui/Dialog.jsx'
import { Field, SelectInput, TextInput } from '../ui/FormControls.jsx'
import { DayPicker } from './DayPicker.jsx'
import { formatShortDate } from '../../lib/dates.js'
import { FIXED_EVENT_CATEGORIES, getFixedEventStart, getStopDay, validateFixedEventInput } from '../../lib/timetable.js'
import { useNow } from '../../hooks/useNow.js'
import { useAppActions, useToday } from '../../state/hooks.js'

/** Add or edit a recurring weekly commitment. A new one starts on `defaultStartDate` (today if not given). */
export function FixedEventDialog({ isOpen, onClose, fixedEvent = null, defaultStartDate }) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={fixedEvent ? 'Edit class or commitment' : 'Add class or commitment'}
      description="Something that repeats every week, like a lecture, lab, shift or practice."
    >
      <FixedEventForm key={fixedEvent?.id ?? 'new'} fixedEvent={fixedEvent} defaultStartDate={defaultStartDate} onClose={onClose} />
    </Dialog>
  )
}

function FixedEventForm({ fixedEvent, defaultStartDate, onClose }) {
  const { addFixedEvent, editFixedEvent, stopFixedEvent, removeFixedEvent } = useAppActions()
  const today = useToday()
  const now = useNow()
  const formId = useId()
  const fieldId = (name) => `${formId}-${name}`
  const [form, setForm] = useState(() => ({
    title: fixedEvent?.title ?? '',
    category: fixedEvent?.category ?? 'class',
    daysOfWeek: fixedEvent?.daysOfWeek ?? [],
    startTime: fixedEvent?.startTime ?? '09:00',
    endTime: fixedEvent?.endTime ?? '10:00',
    location: fixedEvent?.location ?? '',
    // A new one starts on the day chosen (or today); one saved without a first day shows the day it was added.
    validFrom: (fixedEvent ? getFixedEventStart(fixedEvent) : defaultStartDate) || today,
    validTo: fixedEvent?.validTo ?? '',
  }))
  // Saved before the form had a first day (or imported): say which day it is showing from.
  const guessedStart = fixedEvent && !fixedEvent.validFrom ? getFixedEventStart(fixedEvent) : null
  // One with sessions behind it can be stopped instead of removed, so they stay on the calendar.
  const canStop = Boolean(fixedEvent && getStopDay(fixedEvent, now))
  const [errors, setErrors] = useState({})
  const [isSaving, setIsSaving] = useState(false)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)

  const update = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    const result = validateFixedEventInput(form)
    setErrors(result.errors)
    if (!result.isValid) return
    setIsSaving(true)
    const saved = fixedEvent ? await editFixedEvent(fixedEvent.id, result.values) : await addFixedEvent(result.values)
    setIsSaving(false)
    if (saved) onClose()
  }

  const handleStop = async () => {
    setIsSaving(true)
    const stopped = await stopFixedEvent(fixedEvent.id)
    setIsSaving(false)
    if (stopped) onClose()
  }

  const handleDelete = async () => {
    setIsSaving(true)
    const deleted = await removeFixedEvent(fixedEvent.id)
    setIsSaving(false)
    if (deleted) onClose()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_10rem]">
          <Field label="Name" htmlFor={fieldId('title')} error={errors.title}>
            <TextInput id={fieldId('title')} value={form.title} onChange={update('title')} error={errors.title} placeholder="e.g. Corporate Strategy" autoFocus maxLength={120} />
          </Field>
          <Field label="Type" htmlFor={fieldId('category')}>
            <SelectInput id={fieldId('category')} value={form.category} onChange={update('category')} options={FIXED_EVENT_CATEGORIES} />
          </Field>
        </div>

        <div>
          <p id={fieldId('days-label')} className="mb-1.5 text-[13px] font-medium text-ink">
            Repeats on
          </p>
          <DayPicker
            value={form.daysOfWeek}
            onChange={(daysOfWeek) => setForm((current) => ({ ...current, daysOfWeek }))}
            labelledBy={fieldId('days-label')}
          />
          {errors.daysOfWeek && <p className="mt-1.5 text-[12.5px] text-rose-600 dark:text-rose-400">{errors.daysOfWeek}</p>}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Starts" htmlFor={fieldId('startTime')} error={errors.startTime}>
            <TextInput id={fieldId('startTime')} type="time" value={form.startTime} onChange={update('startTime')} error={errors.startTime} />
          </Field>
          <Field label="Ends" htmlFor={fieldId('endTime')} error={errors.endTime}>
            <TextInput id={fieldId('endTime')} type="time" value={form.endTime} onChange={update('endTime')} error={errors.endTime} />
          </Field>
        </div>

        <div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="First day" htmlFor={fieldId('validFrom')} error={errors.validFrom}>
              <TextInput id={fieldId('validFrom')} type="date" value={form.validFrom} onChange={update('validFrom')} error={errors.validFrom} />
            </Field>
            <Field label="Last day" htmlFor={fieldId('validTo')} error={errors.validTo} optional>
              <TextInput id={fieldId('validTo')} type="date" value={form.validTo} min={form.validFrom || undefined} onChange={update('validTo')} error={errors.validTo} />
            </Field>
          </div>
          <p className="mt-1.5 text-[12.5px] text-ink-subtle">
            Pick the day it really started, even a past one, and those weeks show on your calendar too. Leave the last day empty if it keeps going.
          </p>
          {guessedStart && (
            <p className="mt-2 flex gap-2 rounded-lg bg-brand-50 px-3 py-2.5 text-[12.5px] text-brand-700 dark:bg-brand-500/10 dark:text-brand-200">
              <Info size={16} aria-hidden="true" className="mt-px shrink-0" />
              <span>
                This was saved without a first day, so it shows from {formatShortDate(guessedStart)}, the day you added it. If it started earlier, change the
                first day and save.
              </span>
            </p>
          )}
        </div>

        <Field label="Location" htmlFor={fieldId('location')} optional>
          <TextInput id={fieldId('location')} value={form.location} onChange={update('location')} placeholder="e.g. Room 204" maxLength={80} />
        </Field>

        {isConfirmingDelete &&
          (canStop ? (
            <div role="alert" className="rounded-lg border border-line bg-surface-muted px-3.5 py-3 text-[13px] text-ink-muted">
              <p className="font-medium text-ink">Stop “{fixedEvent.title}” from today, or remove it completely?</p>
              <p className="mt-1">
                <span className="font-medium text-ink">Stop from today</span> keeps the sessions you’ve had on your calendar and takes off the ones still to come.{' '}
                <span className="font-medium text-ink">Remove completely</span> takes it off every week, past ones too.
              </p>
            </div>
          ) : (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
              Remove “{fixedEvent.title}” from every week of your timetable?
            </div>
          ))}
      </DialogBody>
      <DialogFooter className={fixedEvent ? 'justify-between' : undefined}>
        {fixedEvent &&
          (isConfirmingDelete ? (
            canStop ? (
              // Phones: full-width buttons, Stop on top. Wider: Keep it · Remove completely · Stop from today.
              <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="ghost" onClick={() => setIsConfirmingDelete(false)} className="max-sm:w-full">
                  Keep it
                </Button>
                <Button variant="ghost" icon={Trash2} onClick={handleDelete} disabled={isSaving} className="text-rose-600 hover:text-rose-700 max-sm:w-full dark:text-rose-400">
                  Remove completely
                </Button>
                <Button variant="primary" icon={CalendarOff} onClick={handleStop} disabled={isSaving} className="max-sm:w-full">
                  Stop from today
                </Button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setIsConfirmingDelete(false)}>
                  Keep it
                </Button>
                <Button variant="danger" icon={Trash2} onClick={handleDelete} disabled={isSaving}>
                  Remove
                </Button>
              </div>
            )
          ) : (
            <Button variant="ghost" icon={Trash2} onClick={() => setIsConfirmingDelete(true)} className="text-rose-600 hover:text-rose-700 dark:text-rose-400">
              Remove
            </Button>
          ))}
        {!isConfirmingDelete && (
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {fixedEvent ? 'Save changes' : 'Add to timetable'}
            </Button>
          </div>
        )}
      </DialogFooter>
    </form>
  )
}
