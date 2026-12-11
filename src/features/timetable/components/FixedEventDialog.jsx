import { useId, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '../../../components/ui/Button.jsx'
import { Dialog, DialogBody, DialogFooter } from '../../../components/ui/Dialog.jsx'
import { Field, SelectInput, TextInput } from '../../../components/ui/FormControls.jsx'
import { cn } from '../../../lib/cn.js'
import { FIXED_EVENT_CATEGORIES, validateFixedEventInput, WEEK_DAYS } from '../../../lib/timetable.js'
import { useAppActions } from '../../../state/hooks.js'

/** Add or edit a recurring weekly commitment. */
export function FixedEventDialog({ isOpen, onClose, fixedEvent = null }) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={fixedEvent ? 'Edit class or commitment' : 'Add class or commitment'}
      description="Something that repeats every week, like a lecture, lab, shift or practice."
    >
      <FixedEventForm key={fixedEvent?.id ?? 'new'} fixedEvent={fixedEvent} onClose={onClose} />
    </Dialog>
  )
}

function FixedEventForm({ fixedEvent, onClose }) {
  const { addFixedEvent, editFixedEvent, removeFixedEvent } = useAppActions()
  const formId = useId()
  const fieldId = (name) => `${formId}-${name}`
  const [form, setForm] = useState(() => ({
    title: fixedEvent?.title ?? '',
    category: fixedEvent?.category ?? 'class',
    daysOfWeek: fixedEvent?.daysOfWeek ?? [],
    startTime: fixedEvent?.startTime ?? '09:00',
    endTime: fixedEvent?.endTime ?? '10:00',
    location: fixedEvent?.location ?? '',
  }))
  const [errors, setErrors] = useState({})
  const [isSaving, setIsSaving] = useState(false)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)

  const update = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))
  const toggleDay = (day) =>
    setForm((current) => ({
      ...current,
      daysOfWeek: current.daysOfWeek.includes(day) ? current.daysOfWeek.filter((value) => value !== day) : [...current.daysOfWeek, day],
    }))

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
          <div role="group" aria-labelledby={fieldId('days-label')} className="grid grid-cols-7 gap-1.5">
            {WEEK_DAYS.map((day) => {
              const isSelected = form.daysOfWeek.includes(day.value)
              return (
                <button
                  key={day.value}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={day.label}
                  onClick={() => toggleDay(day.value)}
                  className={cn(
                    'h-10 rounded-lg border text-[13px] font-medium transition-colors duration-150',
                    isSelected
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-line bg-surface text-ink-muted hover:bg-surface-hover hover:text-ink',
                  )}
                >
                  {day.short}
                </button>
              )
            })}
          </div>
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

        <Field label="Location" htmlFor={fieldId('location')} optional>
          <TextInput id={fieldId('location')} value={form.location} onChange={update('location')} placeholder="e.g. Room 204" maxLength={80} />
        </Field>

        {isConfirmingDelete && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            Remove “{fixedEvent.title}” from every week of your timetable?
          </div>
        )}
      </DialogBody>
      <DialogFooter className={fixedEvent ? 'justify-between' : undefined}>
        {fixedEvent &&
          (isConfirmingDelete ? (
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setIsConfirmingDelete(false)}>
                Keep it
              </Button>
              <Button variant="danger" icon={Trash2} onClick={handleDelete} disabled={isSaving}>
                Remove
              </Button>
            </div>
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
