import { useId, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { formatDuration } from '../../lib/dates.js'
import { netXpForSource } from '../../lib/gamification.js'
import { ESTIMATE_OPTIONS, getCategories, validateTaskInput } from '../../lib/tasks.js'
import { useAppActions, useTasks, useXp } from '../../state/hooks.js'
import { Button } from '../ui/Button.jsx'
import { Dialog, DialogBody, DialogFooter } from '../ui/Dialog.jsx'
import { Field, SelectInput, TextArea, TextInput } from '../ui/FormControls.jsx'
import { PriorityPicker } from './PriorityPicker.jsx'

const ESTIMATE_SELECT = [
  { value: 0, label: 'No estimate' },
  ...ESTIMATE_OPTIONS.map((minutes) => ({ value: minutes, label: formatDuration(minutes) })),
]

/**
 * Create or edit a task. Pass `task` to edit; `defaults` pre-fills a new task.
 */
export function TaskDialog({ isOpen, onClose, task = null, defaults = {} }) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={task ? 'Edit task' : 'Add task'}
      description={task ? null : 'Due dates and estimates help SatsOps plan your day.'}
    >
      <TaskForm key={task?.id ?? 'new'} task={task} defaults={defaults} onClose={onClose} />
    </Dialog>
  )
}

function TaskForm({ task, defaults, onClose }) {
  const tasks = useTasks()
  const { events } = useXp()
  const { addTask, editTask, removeTask } = useAppActions()
  const formId = useId()
  const fieldId = (name) => `${formId}-${name}`

  const [form, setForm] = useState(() => ({
    title: task?.title ?? defaults.title ?? '',
    notes: task?.notes ?? defaults.notes ?? '',
    priority: task?.priority ?? defaults.priority ?? 3,
    dueDate: task?.dueDate ?? defaults.dueDate ?? '',
    estimatedMinutes: task?.estimatedMinutes ?? defaults.estimatedMinutes ?? 30,
    category: task?.category ?? defaults.category ?? 'Academics',
  }))
  const [errors, setErrors] = useState({})
  const [isSaving, setIsSaving] = useState(false)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)

  const categories = getCategories(tasks)
  const estimateOptions = ESTIMATE_SELECT.some((option) => option.value === Number(form.estimatedMinutes))
    ? ESTIMATE_SELECT
    : [...ESTIMATE_SELECT, { value: Number(form.estimatedMinutes), label: formatDuration(Number(form.estimatedMinutes)) }]
  const heldXp = task ? netXpForSource(events, 'task', task.id) : 0

  const update = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    const result = validateTaskInput(form)
    setErrors(result.errors)
    if (!result.isValid) {
      document.getElementById(fieldId(Object.keys(result.errors)[0]))?.focus()
      return
    }
    setIsSaving(true)
    const saved = task ? await editTask(task.id, result.values) : await addTask(result.values)
    setIsSaving(false)
    if (saved) onClose()
  }

  const handleDelete = async () => {
    setIsSaving(true)
    const deleted = await removeTask(task.id)
    setIsSaving(false)
    if (deleted) onClose()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="space-y-4">
        <Field label="Title" htmlFor={fieldId('title')} error={errors.title}>
          <TextInput
            id={fieldId('title')}
            value={form.title}
            onChange={update('title')}
            error={errors.title}
            placeholder="e.g. Revise DCF valuation"
            autoFocus
            maxLength={220}
          />
        </Field>

        <div>
          <p id={fieldId('priority-label')} className="mb-1.5 text-[13px] font-medium text-ink">
            Priority
          </p>
          <PriorityPicker
            value={Number(form.priority)}
            onChange={(priority) => setForm((current) => ({ ...current, priority }))}
            labelledBy={fieldId('priority-label')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Due date" htmlFor={fieldId('dueDate')} error={errors.dueDate} optional>
            <TextInput id={fieldId('dueDate')} type="date" value={form.dueDate ?? ''} onChange={update('dueDate')} error={errors.dueDate} />
          </Field>
          <Field label="Time needed" htmlFor={fieldId('estimatedMinutes')} error={errors.estimatedMinutes}>
            <SelectInput
              id={fieldId('estimatedMinutes')}
              value={Number(form.estimatedMinutes)}
              onChange={update('estimatedMinutes')}
              options={estimateOptions}
              error={errors.estimatedMinutes}
            />
          </Field>
          <Field label="Category" htmlFor={fieldId('category')}>
            <TextInput
              id={fieldId('category')}
              value={form.category}
              onChange={update('category')}
              list={fieldId('categories')}
              placeholder="Academics"
              maxLength={40}
            />
            <datalist id={fieldId('categories')}>
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </Field>
        </div>

        <Field label="Notes" htmlFor={fieldId('notes')} optional>
          <TextArea id={fieldId('notes')} value={form.notes} onChange={update('notes')} placeholder="Links, sub-steps or context" />
        </Field>

        {isConfirmingDelete && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            Delete this task permanently?
            {heldXp > 0 && ` The ${heldXp} XP it earned will be removed.`}
          </div>
        )}
      </DialogBody>

      <DialogFooter className={task ? 'justify-between' : undefined}>
        {task &&
          (isConfirmingDelete ? (
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setIsConfirmingDelete(false)} disabled={isSaving}>
                Keep task
              </Button>
              <Button variant="danger" icon={Trash2} onClick={handleDelete} disabled={isSaving}>
                Delete task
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
              {task ? 'Save changes' : 'Add task'}
            </Button>
          </div>
        )}
      </DialogFooter>
    </form>
  )
}
