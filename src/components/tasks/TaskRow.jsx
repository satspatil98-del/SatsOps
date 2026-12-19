import { CalendarClock, Clock, FileText, Pencil, Repeat, ScanText, Trash2 } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { formatDuration, formatRelativeDay } from '../../lib/dates.js'
import { xpForTask } from '../../lib/gamification.js'
import { describeRepeat, isRepeating } from '../../lib/repeat.js'
import { isOverdue, isTaskDone } from '../../lib/tasks.js'
import { Badge } from '../ui/Badge.jsx'
import { PriorityFlag } from './PriorityFlag.jsx'
import { TaskCheckbox } from './TaskCheckbox.jsx'

/**
 * One task: checkbox, title, meta line and XP. With `onEdit`/`onDelete`, row
 * actions appear (on hover on desktop, always on touch screens). A repeating
 * task's occurrence says how it repeats, and "From yesterday" or "Missed"
 * instead of "Overdue".
 */
export function TaskRow({ task, today, onToggle, onEdit, onDelete, showDueDate = false }) {
  const isDone = isTaskDone(task)
  const repeats = isRepeating(task)
  const overdue = !repeats && isOverdue(task, today)
  const xp = xpForTask(task)

  return (
    <li className="group flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors duration-150 hover:bg-surface-hover">
      <span className="pt-px">
        <TaskCheckbox
          checked={isDone}
          onChange={() => onToggle(task.id, task.occurrenceDate)}
          priority={task.priority}
          label={isDone ? `Mark “${task.title}” as not done` : `Mark “${task.title}” as done`}
        />
      </span>
      <div className="min-w-0 flex-1">
        {onEdit ? (
          <button
            type="button"
            onClick={() => onEdit(task)}
            className={cn(
              'block max-w-full text-left text-sm leading-6 transition-colors duration-200 hover:text-brand-700 dark:hover:text-brand-300',
              isDone ? 'text-ink-subtle line-through decoration-line-strong' : 'text-ink',
            )}
          >
            {task.title}
          </button>
        ) : (
          <p className={cn('text-sm leading-6 transition-colors duration-200', isDone ? 'text-ink-subtle line-through decoration-line-strong' : 'text-ink')}>
            {task.title}
          </p>
        )}
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-subtle">
          <PriorityFlag priority={task.priority} />
          <span>{task.category}</span>
          {task.estimatedMinutes > 0 && (
            <span className="inline-flex items-center gap-1 tabular">
              <Clock size={12} aria-hidden="true" />
              {formatDuration(task.estimatedMinutes)}
            </span>
          )}
          {repeats && (
            <span className="inline-flex items-center gap-1">
              <Repeat size={12} aria-hidden="true" />
              {describeRepeat(task.repeat)}
            </span>
          )}
          {showDueDate && task.dueDate && !overdue && !isDone && !task.isCarriedOver && !task.isMissed && (
            <span className="inline-flex items-center gap-1">
              <CalendarClock size={12} aria-hidden="true" />
              {formatRelativeDay(task.dueDate, today)}
            </span>
          )}
          {task.source === 'photo' && (
            <span className="inline-flex items-center gap-1" title="Added from a photo">
              <ScanText size={12} aria-hidden="true" />
              Photo
            </span>
          )}
          {task.source === 'file' && (
            <span className="inline-flex items-center gap-1" title={task.sourceFile ? `Added from ${task.sourceFile}` : 'Added from a file'}>
              <FileText size={12} aria-hidden="true" />
              File
            </span>
          )}
          {overdue && (
            <Badge tone="danger" icon={CalendarClock}>
              Overdue · {formatRelativeDay(task.dueDate, today)}
            </Badge>
          )}
          {task.isCarriedOver && (
            <Badge tone="warning" icon={CalendarClock}>
              From yesterday
            </Badge>
          )}
          {task.isMissed && <Badge>Missed</Badge>}
        </div>
      </div>
      <div className="flex shrink-0 items-start gap-1">
        <span
          className={cn(
            'pt-0.5 text-[12px] font-semibold whitespace-nowrap tabular transition-colors',
            isDone ? 'text-ink-subtle' : 'text-xp-600 dark:text-xp-400',
          )}
        >
          {isDone ? `+${xp} earned` : `+${xp} XP`}
        </span>
        {(onEdit || onDelete) && (
          <div className="-my-1 ml-1 flex gap-0.5 transition-opacity duration-150 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(task)}
                aria-label={`Edit “${task.title}”`}
                className="grid size-8 place-items-center rounded-md text-ink-subtle hover:bg-surface hover:text-ink"
              >
                <Pencil size={14} aria-hidden="true" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(task)}
                aria-label={`Delete “${task.title}”`}
                className="grid size-8 place-items-center rounded-md text-ink-subtle hover:bg-surface hover:text-rose-600"
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  )
}
