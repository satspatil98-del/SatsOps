import { useId, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '../../../components/ui/Button.jsx'
import { Dialog, DialogBody, DialogFooter } from '../../../components/ui/Dialog.jsx'
import { Field, TextArea, TextInput } from '../../../components/ui/FormControls.jsx'
import { SegmentedControl } from '../../../components/ui/SegmentedControl.jsx'
import { EVENT_TYPES, validateEventInput } from '../../../lib/timetable.js'
import { useAppActions } from '../../../state/hooks.js'

/** Add or edit a one-off dated event such as an exam. */
export function EventDialog({ isOpen, onClose, event = null, defaultDate }) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={event ? 'Edit exam or event' : 'Add exam or event'}
      description="A one-off date, like an exam, interview or guest lecture."
    >
      <EventForm key={event?.id ?? 'new'} event={event} defaultDate={defaultDate} onClose={onClose} />
    </Dialog>
  )
}

function EventForm({ event, defaultDate, onClose }) {
  const { addEvent, editEvent, removeEvent } = useAppActions()
  const formId = useId()
  const fieldId = (name) => `${formId}-${name}`
  const [form, setForm] = useState(() => ({
    type: event?.type ?? 'exam',
    title: event?.title ?? '',
    date: event?.date ?? defaultDate ?? '',
    startTime: event?.startTime ?? '',
    endTime: event?.endTime ?? '',
    location: event?.location ?? '',
    notes: event?.notes ?? '',
  }))
  const [errors, setErrors] = useState({})
  const [isSaving, setIsSaving] = useState(false)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const update = (name) => (inputEvent) => setForm((current) => ({ ...current, [name]: inputEvent.target.value }))
  const linkedCount = event?.linkedTaskIds?.length ?? 0

  const handleSubmit = async (submitEvent) => {
    submitEvent.preventDefault()
    const result = validateEventInput(form)
    setErrors(result.errors)
    if (!result.isValid) return
    setIsSaving(true)
    const saved = event ? await editEvent(event.id, result.values) : await addEvent(result.values)
    setIsSaving(false)
    if (saved) onClose()
  }

  const handleDelete = async () => {
    setIsSaving(true)
    const deleted = await removeEvent(event.id)
    setIsSaving(false)
    if (deleted) onClose()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="space-y-4">
        <SegmentedControl
          label="Kind"
          options={EVENT_TYPES}
          value={form.type}
          onChange={(type) => setForm((current) => ({ ...current, type }))}
        />
        <Field label="Name" htmlFor={fieldId('title')} error={errors.title}>
          <TextInput
            id={fieldId('title')}
            value={form.title}
            onChange={update('title')}
            error={errors.title}
            placeholder={form.type === 'exam' ? 'e.g. Corporate Finance mid-term exam' : 'e.g. Guest lecture'}
            autoFocus
            maxLength={160}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Date" htmlFor={fieldId('date')} error={errors.date}>
            <TextInput id={fieldId('date')} type="date" value={form.date} onChange={update('date')} error={errors.date} />
          </Field>
          <Field label="Starts" htmlFor={fieldId('startTime')} error={errors.startTime} optional>
            <TextInput id={fieldId('startTime')} type="time" value={form.startTime ?? ''} onChange={update('startTime')} error={errors.startTime} />
          </Field>
          <Field label="Ends" htmlFor={fieldId('endTime')} error={errors.endTime} optional>
            <TextInput id={fieldId('endTime')} type="time" value={form.endTime ?? ''} onChange={update('endTime')} error={errors.endTime} />
          </Field>
        </div>
        <Field label="Location" htmlFor={fieldId('location')} optional>
          <TextInput id={fieldId('location')} value={form.location} onChange={update('location')} placeholder="e.g. Exam Hall B" maxLength={80} />
        </Field>
        <Field label="Notes" htmlFor={fieldId('notes')} optional>
          <TextArea id={fieldId('notes')} value={form.notes} onChange={update('notes')} rows={2} placeholder="Syllabus, what to bring…" />
        </Field>
        {isConfirmingDelete && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            Delete “{event.title}”?
            {linkedCount > 0 && ` Its ${linkedCount} revision ${linkedCount === 1 ? 'task stays' : 'tasks stay'} on your task list.`}
          </div>
        )}
      </DialogBody>
      <DialogFooter className={event ? 'justify-between' : undefined}>
        {event &&
          (isConfirmingDelete ? (
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setIsConfirmingDelete(false)}>
                Keep it
              </Button>
              <Button variant="danger" icon={Trash2} onClick={handleDelete} disabled={isSaving}>
                Delete
              </Button>
            </div>
          ) : (
            <Button variant="ghost" icon={Trash2} onClick={() => setIsConfirmingDelete(true)} className="text-rose-600 hover:text-rose-700 dark:text-rose-400">
              Delete
            </Button>
          ))}
        {!isConfirmingDelete && (
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {event ? 'Save changes' : form.type === 'exam' ? 'Add exam' : 'Add event'}
            </Button>
          </div>
        )}
      </DialogFooter>
    </form>
  )
}
