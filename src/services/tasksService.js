import { TASK_STATUS } from '../lib/tasks.js'
import { newEntity } from './entity.js'
import { insertItem, patchItem, removeWhere, updateDb } from './storage.js'

/**
 * Create a task from validated values (see validateTaskInput), plus optional
 * source ('manual' | 'photo' | 'file') and sourceFile (the upload's file name).
 */
export async function createTask(values) {
  return insertItem(
    'tasks',
    newEntity({ source: 'manual', sourceFile: null, ...values, status: TASK_STATUS.TODO, completedAt: null }),
  )
}

/** Update editable fields of a task. */
export async function updateTask(taskId, values) {
  return patchItem('tasks', taskId, values)
}

/** Mark a task done or not done. Resolves with the updated task. */
export async function setTaskCompleted(taskId, isCompleted) {
  return patchItem('tasks', taskId, {
    status: isCompleted ? TASK_STATUS.DONE : TASK_STATUS.TODO,
    completedAt: isCompleted ? new Date().toISOString() : null,
  })
}

/** Mark one occurrence of a repeating task (its date) done or not done. Resolves with the updated task. */
export async function setOccurrenceCompleted(taskId, dateKey, isCompleted) {
  return updateDb((db) => {
    const task = (db.tasks ?? []).find((item) => item.id === taskId)
    if (!task) throw new Error(`Task ${taskId} not found.`)
    const completions = { ...(task.completions ?? {}) }
    if (isCompleted) completions[dateKey] = new Date().toISOString()
    else delete completions[dateKey]
    Object.assign(task, { completions, updatedAt: new Date().toISOString() })
    return structuredClone(task)
  })
}

/** Delete a task and any schedule blocks planned for it. */
export async function deleteTask(taskId) {
  const removedBlockIds = await removeWhere('scheduleBlocks', (block) => block.refId === taskId)
  await removeWhere('tasks', (task) => task.id === taskId)
  return { removedBlockIds }
}
