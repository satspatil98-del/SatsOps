import { useMemo, useState } from 'react'
import { ListChecks, Plus, SearchX } from 'lucide-react'
import { AddMenu } from '../../components/capture/AddMenu.jsx'
import { CaptureDialog } from '../../components/capture/CaptureDialog.jsx'
import { PageHeader } from '../../components/layout/PageHeader.jsx'
import { TaskDialog } from '../../components/tasks/TaskDialog.jsx'
import { TaskRow } from '../../components/tasks/TaskRow.jsx'
import { EventDialog } from '../../components/timetable/EventDialog.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx'
import { EmptyState } from '../../components/ui/EmptyState.jsx'
import { usePageTitle } from '../../hooks/usePageTitle.js'
import { cn } from '../../lib/cn.js'
import { addDays } from '../../lib/dates.js'
import { netXpForSource } from '../../lib/gamification.js'
import { getTaskListItems, isRepeating } from '../../lib/repeat.js'
import { filterTasks, getCategories, groupTasksByDue, isTaskDone, taskKey } from '../../lib/tasks.js'
import { useAppActions, useTasks, useToday, useXp } from '../../state/hooks.js'
import { TaskFilters } from './components/TaskFilters.jsx'

const DEFAULT_FILTERS = { query: '', status: 'open', priority: 'all', category: 'all' }

export function TasksPage() {
  usePageTitle('Tasks')
  const tasks = useTasks()
  const today = useToday()
  const { events } = useXp()
  const { toggleTask, removeTask } = useAppActions()

  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [dialog, setDialog] = useState({ type: null, task: null })
  const closeDialog = () => setDialog({ type: null, task: null })

  const categories = useMemo(() => getCategories(tasks), [tasks])
  // A repeating task is listed once, at its current day, plus each time it was done.
  const items = useMemo(() => getTaskListItems(tasks, today), [tasks, today])
  const groups = useMemo(
    () =>
      groupTasksByDue(filterTasks(items, filters), {
        todayKey: today,
        tomorrowKey: addDays(today, 1),
        weekKey: addDays(today, 7),
      }),
    [items, filters, today],
  )
  const openCount = items.filter((task) => !isTaskDone(task)).length
  const shownCount = groups.reduce((total, group) => total + group.tasks.length, 0)
  const isFiltered = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS)

  const deleting = dialog.type === 'delete' ? dialog.task : null
  const deletingXp = deleting ? netXpForSource(events, 'task', deleting.id) : 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks"
        description={`${openCount} open ${openCount === 1 ? 'task' : 'tasks'}. Complete them to earn XP.`}
        actions={<AddMenu types={['task', 'event']} onSelect={(type) => setDialog({ type, task: null })} />}
      />

      <TaskFilters filters={filters} categories={categories} onChange={setFilters} />

      {groups.length === 0 ? (
        <Card>
          {tasks.length === 0 ? (
            <EmptyState icon={ListChecks} title="No tasks yet" description="Add your first task, or capture one from a photo of an email or notice.">
              <Button variant="primary" icon={Plus} className="mt-4" onClick={() => setDialog({ type: 'task', task: null })}>
                Add task
              </Button>
            </EmptyState>
          ) : (
            <EmptyState icon={SearchX} title="No tasks match these filters" description="Try a different search or show all tasks.">
              <Button className="mt-4" onClick={() => setFilters(DEFAULT_FILTERS)}>
                Clear filters
              </Button>
            </EmptyState>
          )}
        </Card>
      ) : (
        <div className="space-y-5">
          {isFiltered && (
            <p className="text-[13px] text-ink-subtle" aria-live="polite">
              Showing {shownCount} {shownCount === 1 ? 'task' : 'tasks'}
            </p>
          )}
          {groups.map((group) => (
            <section key={group.key} aria-labelledby={`group-${group.key}`}>
              <h2
                id={`group-${group.key}`}
                className={cn(
                  'mb-2 flex items-center gap-2 px-1 text-[13px] font-semibold',
                  group.key === 'overdue' ? 'text-rose-600 dark:text-rose-400' : 'text-ink',
                )}
              >
                {group.label}
                <span className="font-normal text-ink-subtle tabular">{group.tasks.length}</span>
              </h2>
              <Card className="px-3 py-1.5">
                <ul className="divide-y divide-line/70">
                  {group.tasks.map((task) => (
                    <TaskRow
                      key={taskKey(task)}
                      task={task}
                      today={today}
                      onToggle={toggleTask}
                      onEdit={(item) => setDialog({ type: 'task', task: item })}
                      onDelete={(item) => setDialog({ type: 'delete', task: item })}
                      showDueDate={['week', 'later'].includes(group.key)}
                    />
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}

      <TaskDialog
        isOpen={dialog.type === 'task'}
        task={dialog.task}
        defaults={{ dueDate: today }}
        onClose={closeDialog}
      />
      <EventDialog isOpen={dialog.type === 'event'} defaultDate={today} onClose={closeDialog} />
      <CaptureDialog
        isOpen={dialog.type === 'photo' || dialog.type === 'file'}
        mode={dialog.type === 'file' ? 'file' : 'photo'}
        onClose={closeDialog}
      />
      <ConfirmDialog
        isOpen={Boolean(deleting)}
        onClose={closeDialog}
        title="Delete task?"
        message={
          !deleting
            ? ''
            : isRepeating(deleting)
              ? `“${deleting.title}” repeats. Deleting it stops every future one; the XP you’ve earned from it stays.`
              : `“${deleting.title}” will be deleted permanently.${deletingXp > 0 ? ` The ${deletingXp} XP it earned will be removed.` : ''}`
        }
        confirmLabel="Delete task"
        onConfirm={() => removeTask(deleting.id)}
      />
    </div>
  )
}
