import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react'
import { CalendarPlus, CircleCheck, Crown, Flame, RotateCcw, ScanText, Sparkles, Trash2, Undo2 } from 'lucide-react'
import { useToast } from '../components/ui/toast/useToast.js'
import { buildRevisionDates } from '../lib/capture.js'
import { formatTime } from '../lib/dates.js'
import {
  HABIT_CHECK_IN_XP,
  STREAK_BONUSES,
  getLevelProgress,
  netXpForSource,
  sumXp,
  xpForTask,
} from '../lib/gamification.js'
import { getCurrentStreak } from '../lib/streaks.js'
import { isTaskDone } from '../lib/tasks.js'
import { loadAppData, resetToSampleData } from '../services/appDataService.js'
import { setHabitCheckIn } from '../services/habitsService.js'
import { updateProfile } from '../services/profileService.js'
import { createTask, deleteTask as deleteTaskRecord, setTaskCompleted, updateTask as updateTaskRecord } from '../services/tasksService.js'
import {
  createEvent as createEventRecord,
  createFixedEvent as createFixedEventRecord,
  deleteEvent as deleteEventRecord,
  deleteFixedEvent as deleteFixedEventRecord,
  updateEvent as updateEventRecord,
  updateFixedEvent as updateFixedEventRecord,
} from '../services/timetableService.js'
import { recordXpEvents } from '../services/xpService.js'
import { AppActionsContext, AppStateContext } from './appDataContext.js'
import { appReducer, initialAppState } from './appReducer.js'
import { useThemeClass } from './useThemeClass.js'

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

export function AppDataProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, initialAppState)
  const { notify } = useToast()

  // Actions read the latest state through a ref so they can stay stable.
  const stateRef = useRef(state)
  useLayoutEffect(() => {
    stateRef.current = state
  }, [state])

  // Ignore repeat clicks on an item while its previous update is in flight.
  const pending = useRef(new Set())

  useEffect(() => {
    let isActive = true
    loadAppData()
      .then((data) => isActive && dispatch({ type: 'data/loaded', data }))
      .catch((error) => isActive && dispatch({ type: 'data/failed', error: error.message }))
    return () => {
      isActive = false
    }
  }, [])

  useThemeClass(state.profile?.theme ?? 'light')

  const upserted = (collection, ...items) => dispatch({ type: 'items/upserted', collection, items })
  const removed = (collection, ...ids) => dispatch({ type: 'items/removed', collection, ids })

  /** Append XP entries, update state and give feedback (XP toast, level-up toast). */
  const applyXp = useCallback(
    async (entries, label) => {
      const before = getLevelProgress(sumXp(stateRef.current.xpEvents))
      const events = await recordXpEvents(entries)
      if (events.length === 0) return
      dispatch({ type: 'xp/recorded', events })

      const delta = events.reduce((total, event) => total + event.amount, 0)
      const after = getLevelProgress(before.totalXp + delta)
      const hasBonus = events.some((event) => event.reason.includes('streak bonus'))

      notify(
        delta > 0
          ? {
              title: `+${delta} XP`,
              description: hasBonus ? `${label}: streak bonus included` : label,
              tone: 'xp',
              icon: hasBonus ? Flame : Sparkles,
            }
          : { title: `−${Math.abs(delta)} XP`, description: label, tone: 'neutral', icon: Undo2 },
      )

      if (after.level > before.level) {
        notify({
          title: `Level ${after.level} reached`,
          description:
            after.rank !== before.rank ? `New rank unlocked: ${after.rank}` : `${after.rank}: keep the momentum going`,
          tone: 'xp',
          icon: Crown,
        })
      }
    },
    [notify],
  )

  /** Run one action at a time per key; report failures as a toast. Resolves with the action's result. */
  const runExclusive = useCallback(
    async (key, work) => {
      if (pending.current.has(key)) return undefined
      pending.current.add(key)
      try {
        return await work()
      } catch (error) {
        notify({ title: 'Something went wrong', description: error.message, tone: 'danger' })
        return undefined
      } finally {
        pending.current.delete(key)
      }
    },
    [notify],
  )

  // ------------------------------------------------------------------ tasks

  const toggleTask = useCallback(
    (taskId) =>
      runExclusive(`task:${taskId}`, async () => {
        const task = stateRef.current.tasks.find((item) => item.id === taskId)
        if (!task) return
        const isCompleting = !isTaskDone(task)

        upserted('tasks', await setTaskCompleted(taskId, isCompleting))

        const amount = isCompleting
          ? xpForTask(task)
          : -netXpForSource(stateRef.current.xpEvents, 'task', taskId)
        await applyXp(
          [{ sourceType: 'task', sourceId: taskId, amount, reason: isCompleting ? 'Task completed' : 'Task reopened' }],
          isCompleting ? task.title : `Reopened: ${task.title}`,
        )
      }),
    [applyXp, runExclusive],
  )

  const addTask = useCallback(
    (values) =>
      runExclusive('task:create', async () => {
        const task = await createTask(values)
        upserted('tasks', task)
        notify({ title: 'Task added', description: task.title, tone: 'success', icon: CircleCheck })
        return task
      }),
    [notify, runExclusive],
  )

  const editTask = useCallback(
    (taskId, values) =>
      runExclusive(`task:${taskId}`, async () => {
        const task = await updateTaskRecord(taskId, values)
        upserted('tasks', task)
        notify({ title: 'Task updated', description: task.title, tone: 'success', icon: CircleCheck })
        return task
      }),
    [notify, runExclusive],
  )

  /** Delete a task. XP it earned is reversed, so XP always reflects tasks that exist. */
  const removeTask = useCallback(
    (taskId) =>
      runExclusive(`task:${taskId}`, async () => {
        const task = stateRef.current.tasks.find((item) => item.id === taskId)
        if (!task) return false
        const { removedBlockIds } = await deleteTaskRecord(taskId)
        removed('tasks', taskId)
        if (removedBlockIds.length) removed('scheduleBlocks', ...removedBlockIds)

        const heldXp = netXpForSource(stateRef.current.xpEvents, 'task', taskId)
        if (heldXp > 0) {
          await applyXp([{ sourceType: 'task', sourceId: taskId, amount: -heldXp, reason: 'Task deleted' }], `Deleted: ${task.title}`)
        } else {
          notify({ title: 'Task deleted', description: task.title, icon: Trash2 })
        }
        return true
      }),
    [applyXp, notify, runExclusive],
  )

  // ----------------------------------------------------------------- habits

  const toggleHabitCheckIn = useCallback(
    (habitId, dateKey) =>
      runExclusive(`habit:${habitId}:${dateKey}`, async () => {
        const habit = stateRef.current.habits.find((item) => item.id === habitId)
        if (!habit) return
        const isCheckingIn = !habit.log.includes(dateKey)

        const updatedHabit = await setHabitCheckIn(habitId, dateKey, isCheckingIn)
        upserted('habits', updatedHabit)

        const sourceId = `${habitId}:${dateKey}`
        const entries = []
        if (isCheckingIn) {
          entries.push({ sourceType: 'habit', sourceId, amount: HABIT_CHECK_IN_XP, reason: 'Habit check-in' })
          const streak = getCurrentStreak(updatedHabit.log, dateKey, habit.frequency)
          if (STREAK_BONUSES[streak]) {
            entries.push({
              sourceType: 'habit',
              sourceId,
              amount: STREAK_BONUSES[streak],
              reason: `${streak}-day streak bonus`,
            })
          }
        } else {
          entries.push({
            sourceType: 'habit',
            sourceId,
            amount: -netXpForSource(stateRef.current.xpEvents, 'habit', sourceId),
            reason: 'Check-in undone',
          })
        }
        await applyXp(entries, isCheckingIn ? habit.title : `Undone: ${habit.title}`)
      }),
    [applyXp, runExclusive],
  )

  // -------------------------------------------------------------- timetable

  const addFixedEvent = useCallback(
    (values) =>
      runExclusive('fixed:create', async () => {
        const event = await createFixedEventRecord(values)
        upserted('fixedEvents', event)
        notify({ title: 'Added to your timetable', description: event.title, tone: 'success', icon: CalendarPlus })
        return event
      }),
    [notify, runExclusive],
  )

  const editFixedEvent = useCallback(
    (id, values) =>
      runExclusive(`fixed:${id}`, async () => {
        const event = await updateFixedEventRecord(id, values)
        upserted('fixedEvents', event)
        notify({ title: 'Timetable updated', description: event.title, tone: 'success', icon: CalendarPlus })
        return event
      }),
    [notify, runExclusive],
  )

  const removeFixedEvent = useCallback(
    (id) =>
      runExclusive(`fixed:${id}`, async () => {
        const event = stateRef.current.fixedEvents.find((item) => item.id === id)
        await deleteFixedEventRecord(id)
        removed('fixedEvents', id)
        notify({ title: 'Removed from your timetable', description: event?.title, icon: Trash2 })
        return true
      }),
    [notify, runExclusive],
  )

  const addEvent = useCallback(
    (values) =>
      runExclusive('event:create', async () => {
        const event = await createEventRecord(values)
        upserted('events', event)
        notify({ title: event.type === 'exam' ? 'Exam added' : 'Event added', description: event.title, tone: 'success', icon: CalendarPlus })
        return event
      }),
    [notify, runExclusive],
  )

  const editEvent = useCallback(
    (id, values) =>
      runExclusive(`event:${id}`, async () => {
        const event = await updateEventRecord(id, values)
        upserted('events', event)
        notify({ title: 'Event updated', description: event.title, tone: 'success', icon: CalendarPlus })
        return event
      }),
    [notify, runExclusive],
  )

  const removeEvent = useCallback(
    (id) =>
      runExclusive(`event:${id}`, async () => {
        const event = stateRef.current.events.find((item) => item.id === id)
        await deleteEventRecord(id)
        removed('events', id)
        notify({ title: 'Event deleted', description: event?.title, icon: Trash2 })
        return true
      }),
    [notify, runExclusive],
  )

  // ---------------------------------------------------------- smart capture

  /**
   * Save reviewed items from a photo. Exams and events go on the schedule;
   * exams can add revision tasks; tasks get a due date.
   * @param {Array} drafts reviewed items (see lib/capture.js), each with `includeRevision` for exams
   */
  const importCapturedItems = useCallback(
    (drafts, today) =>
      runExclusive('capture:import', async () => {
        const counts = { exam: 0, event: 0, task: 0, revision: 0 }
        const created = { tasks: [], events: [] }

        for (const draft of drafts) {
          if (draft.type === 'task') {
            const notes = [draft.startTime ? `Due by ${formatTime(draft.startTime)}.` : '', 'Added from a photo.']
              .filter(Boolean)
              .join(' ')
            created.tasks.push(
              await createTask({
                title: draft.title,
                notes,
                priority: draft.priority,
                dueDate: draft.date,
                estimatedMinutes: draft.estimatedMinutes ?? 30,
                category: draft.category,
              }),
            )
            counts.task += 1
            continue
          }

          const revisionTasks = []
          if (draft.type === 'exam' && draft.includeRevision) {
            const dates = buildRevisionDates(draft.date, today)
            for (const [index, dueDate] of dates.entries()) {
              revisionTasks.push(
                await createTask({
                  title: `Revise for ${draft.title} (${index + 1}/${dates.length})`,
                  notes: `Revision session before the exam on ${draft.date}. Added from a photo.`,
                  priority: draft.priority,
                  dueDate,
                  estimatedMinutes: 60,
                  category: draft.category,
                }),
              )
            }
            counts.revision += revisionTasks.length
          }

          created.events.push(
            await createEventRecord({
              title: draft.title,
              type: draft.type === 'exam' ? 'exam' : 'event',
              date: draft.date,
              startTime: draft.startTime || null,
              endTime: draft.endTime || null,
              location: draft.location ?? '',
              notes: draft.sourceText ? `From photo: “${draft.sourceText.slice(0, 280)}”` : '',
              source: 'photo',
              linkedTaskIds: revisionTasks.map((task) => task.id),
            }),
          )
          created.tasks.push(...revisionTasks)
          counts[draft.type === 'exam' ? 'exam' : 'event'] += 1
        }

        if (created.tasks.length) upserted('tasks', ...created.tasks)
        if (created.events.length) upserted('events', ...created.events)

        const parts = [
          counts.exam && plural(counts.exam, 'exam'),
          counts.event && plural(counts.event, 'event'),
          counts.task && plural(counts.task, 'task'),
          counts.revision && plural(counts.revision, 'revision task'),
        ].filter(Boolean)
        notify({ title: 'Added from photo', description: parts.join(', '), tone: 'success', icon: ScanText })
        return created
      }),
    [notify, runExclusive],
  )

  // --------------------------------------------------------------- settings

  const setTheme = useCallback(
    (theme) =>
      runExclusive('profile:theme', async () => {
        dispatch({ type: 'profile/updated', profile: { theme } })
        await updateProfile({ theme })
      }),
    [runExclusive],
  )

  const resetSampleData = useCallback(
    () =>
      runExclusive('data:reset', async () => {
        const data = await resetToSampleData()
        dispatch({ type: 'data/loaded', data })
        notify({ title: 'Sample data restored', description: 'Everything is back to its starting state.', icon: RotateCcw })
      }),
    [notify, runExclusive],
  )

  const actions = useMemo(
    () => ({
      toggleTask,
      addTask,
      editTask,
      removeTask,
      toggleHabitCheckIn,
      addFixedEvent,
      editFixedEvent,
      removeFixedEvent,
      addEvent,
      editEvent,
      removeEvent,
      importCapturedItems,
      setTheme,
      resetSampleData,
    }),
    [
      toggleTask,
      addTask,
      editTask,
      removeTask,
      toggleHabitCheckIn,
      addFixedEvent,
      editFixedEvent,
      removeFixedEvent,
      addEvent,
      editEvent,
      removeEvent,
      importCapturedItems,
      setTheme,
      resetSampleData,
    ],
  )

  return (
    <AppActionsContext.Provider value={actions}>
      <AppStateContext.Provider value={state}>{children}</AppStateContext.Provider>
    </AppActionsContext.Provider>
  )
}
