import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react'
import { CalendarOff, CalendarPlus, CircleCheck, Coins, Crown, Eraser, FileText, Flame, RotateCcw, ScanText, ShoppingBag, ShoppingCart, Sparkles, Trash2, Undo2 } from 'lucide-react'
import { useToast } from '../components/ui/toast/useToast.js'
import { buildRevisionDates } from '../lib/capture.js'
import { addDays, diffInDays, formatTime, toDateKey } from '../lib/dates.js'
import {
  HABIT_CHECK_IN_XP,
  STREAK_BONUSES,
  getLevelProgress,
  netXpForSource,
  sumXp,
  xpForTask,
} from '../lib/gamification.js'
import { CURRENCIES, formatMoney, getCurrency } from '../lib/money.js'
import { getReminderSettings, REMINDER_LEAD_OPTIONS } from '../lib/reminders.js'
import { getCurrentStreak } from '../lib/streaks.js'
import { getTodaysOccurrence, isRepeating, occurrenceXpId } from '../lib/repeat.js'
import { isTaskDone } from '../lib/tasks.js'
import { getStopDay } from '../lib/timetable.js'
import { clearAllData, loadAppData, resetToSampleData, watchPlannerChanges } from '../services/appDataService.js'
import { createExpense, deleteExpense, updateExpense } from '../services/expensesService.js'
import { setHabitCheckIn } from '../services/habitsService.js'
import {
  createShoppingItem,
  deleteShoppingItem,
  setShoppingItemBought,
  updateShoppingItem as updateShoppingItemRecord,
} from '../services/shoppingService.js'
import { updateProfile } from '../services/profileService.js'
import { createTask, deleteTask as deleteTaskRecord, setOccurrenceCompleted, setTaskCompleted, updateTask as updateTaskRecord } from '../services/tasksService.js'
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

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : word.endsWith('s') ? 'es' : 's'}`

/** 'Chai · ₹25', for toasts. */
const describeExpense = (expense, profile) => `${expense.title} · ${formatMoney(expense.amount, getCurrency(profile))}`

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
    const load = () =>
      loadAppData()
        .then((data) => isActive && dispatch({ type: 'data/loaded', data }))
        .catch((error) => isActive && dispatch({ type: 'data/failed', error: error.message }))
    load()
    // Changes synced from the account's other devices, or made in another tab.
    const stopWatching = watchPlannerChanges(load)
    return () => {
      isActive = false
      stopWatching()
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

  /** Tick or untick a task. For a repeating task, pass the occurrence's date (default: today's on the list). */
  const toggleTask = useCallback(
    (taskId, occurrenceDate = null) =>
      runExclusive(`task:${taskId}`, async () => {
        const task = stateRef.current.tasks.find((item) => item.id === taskId)
        if (!task) return
        if (isRepeating(task)) {
          const date = occurrenceDate ?? getTodaysOccurrence(task, toDateKey())?.occurrenceDate
          if (!date) return
          const isCompleting = !task.completions?.[date]
          upserted('tasks', await setOccurrenceCompleted(taskId, date, isCompleting))
          // Each occurrence earns (and gives back) its own XP.
          const sourceId = occurrenceXpId(taskId, date)
          const amount = isCompleting ? xpForTask(task) : -netXpForSource(stateRef.current.xpEvents, 'task', sourceId)
          await applyXp(
            [{ sourceType: 'task', sourceId, amount, reason: isCompleting ? 'Task completed' : 'Task reopened' }],
            isCompleting ? task.title : `Reopened: ${task.title}`,
          )
          return
        }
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

  // Stop from today: set its last day so the sessions that happened stay on the calendar.
  const stopFixedEvent = useCallback(
    (id) =>
      runExclusive(`fixed:${id}`, async () => {
        const current = stateRef.current.fixedEvents.find((item) => item.id === id)
        const lastDay = current ? getStopDay(current, new Date()) : null
        if (!lastDay) return null
        const event = await updateFixedEventRecord(id, { validTo: lastDay })
        upserted('fixedEvents', event)
        notify({ title: 'Stopped from today', description: `${event.title}: past weeks stay on your calendar`, tone: 'success', icon: CalendarOff })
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
   * Save what the user reviewed after adding a photo or file. New items are
   * created, changed ones updated and removed classes deleted (or trimmed to the
   * days the upload didn't cover). Exams can add revision tasks.
   * @param {{ items: object[], classes: object[], source: 'photo' | 'file', sourceFile: string | null }} upload
   *   only the included drafts; each has a `status` (see lib/importDiff.js)
   */
  const importReviewedItems = useCallback(
    ({ items = [], classes = [], source, sourceFile = null }, today) =>
      runExclusive('capture:import', async () => {
        const origin = { source, sourceFile }
        const label = source === 'file' && sourceFile ? sourceFile : 'a photo'
        const counts = { class: 0, exam: 0, event: 0, task: 0, revision: 0, updated: 0, removed: 0 }
        const saved = { tasks: [], events: [], fixedEvents: [] }
        const removedClassIds = []

        for (const draft of items) {
          if (draft.type === 'task') {
            saved.tasks.push(
              await createTask({
                title: draft.title,
                notes: draft.startTime ? `Due by ${formatTime(draft.startTime)}.` : '',
                priority: draft.priority,
                dueDate: draft.date,
                estimatedMinutes: draft.estimatedMinutes ?? 30,
                category: draft.category,
                ...origin,
              }),
            )
            counts.task += 1
            continue
          }

          const fields = {
            title: draft.title,
            type: draft.type === 'exam' ? 'exam' : 'event',
            date: draft.date,
            startTime: draft.startTime || null,
            endTime: draft.endTime || null,
            location: draft.location ?? '',
          }

          if (draft.status === 'changed' && draft.existingId) {
            const previous = stateRef.current.events.find((event) => event.id === draft.existingId)
            saved.events.push(await updateEventRecord(draft.existingId, fields))
            // Revision sessions move with the exam.
            const shift = previous && previous.date !== draft.date ? diffInDays(previous.date, draft.date) : 0
            for (const taskId of shift ? (previous.linkedTaskIds ?? []) : []) {
              const task = stateRef.current.tasks.find((item) => item.id === taskId)
              if (!task || isTaskDone(task)) continue
              const moved = addDays(task.dueDate, shift)
              saved.tasks.push(await updateTaskRecord(taskId, { dueDate: moved < today ? today : moved }))
            }
            counts.updated += 1
            continue
          }

          const revisionTasks = []
          if (draft.type === 'exam' && draft.includeRevision) {
            const dates = buildRevisionDates(draft.date, today)
            for (const [index, dueDate] of dates.entries()) {
              revisionTasks.push(
                await createTask({
                  title: `Revise for ${draft.title} (${index + 1}/${dates.length})`,
                  notes: `Revision session before the exam on ${draft.date}.`,
                  priority: draft.priority,
                  dueDate,
                  estimatedMinutes: 60,
                  category: draft.category,
                  ...origin,
                }),
              )
            }
            counts.revision += revisionTasks.length
          }
          saved.events.push(
            await createEventRecord({
              ...fields,
              notes: draft.sourceText ? `From ${label}: “${draft.sourceText.slice(0, 280)}”` : '',
              ...origin,
              linkedTaskIds: revisionTasks.map((task) => task.id),
            }),
          )
          saved.tasks.push(...revisionTasks)
          counts[fields.type] += 1
        }

        for (const draft of classes) {
          const fields = {
            title: draft.title,
            category: draft.category,
            daysOfWeek: draft.daysOfWeek,
            startTime: draft.startTime,
            endTime: draft.endTime,
            location: draft.location ?? '',
          }
          if (draft.status === 'new') {
            saved.fixedEvents.push(await createFixedEventRecord({ ...fields, ...origin }))
            counts.class += 1
          } else if (draft.status === 'changed') {
            saved.fixedEvents.push(await updateFixedEventRecord(draft.existingId, { ...fields, ...origin }))
            counts.updated += 1
          } else if (draft.status === 'unchanged') {
            // The upload now describes this class, so the next upload can compare with it.
            saved.fixedEvents.push(await updateFixedEventRecord(draft.existingId, origin))
          } else if (draft.status === 'removed') {
            if (draft.remainingDays?.length) {
              saved.fixedEvents.push(await updateFixedEventRecord(draft.existingId, { daysOfWeek: draft.remainingDays }))
            } else {
              await deleteFixedEventRecord(draft.existingId)
              removedClassIds.push(draft.existingId)
            }
            counts.removed += 1
          }
        }

        if (saved.tasks.length) upserted('tasks', ...saved.tasks)
        if (saved.events.length) upserted('events', ...saved.events)
        if (saved.fixedEvents.length) upserted('fixedEvents', ...saved.fixedEvents)
        if (removedClassIds.length) removed('fixedEvents', ...removedClassIds)

        const parts = [
          counts.class && plural(counts.class, 'class'),
          counts.exam && plural(counts.exam, 'exam'),
          counts.event && plural(counts.event, 'event'),
          counts.task && plural(counts.task, 'task'),
          counts.revision && plural(counts.revision, 'revision task'),
          counts.updated && `${counts.updated} updated`,
          counts.removed && `${counts.removed} removed`,
        ].filter(Boolean)
        notify({
          title: source === 'file' ? 'Saved from your file' : 'Saved from your photo',
          description: parts.join(', ') || 'Nothing needed changing.',
          tone: 'success',
          icon: source === 'file' ? FileText : ScanText,
        })
        return saved
      }),
    [notify, runExclusive],
  )

  // ----------------------------------------------------------- Cart Compass

  const addShoppingItem = useCallback(
    (values) =>
      runExclusive('shopping:create', async () => {
        const item = await createShoppingItem(values)
        upserted('shoppingItems', item)
        notify({ title: 'Added to Cart Compass', description: item.title, tone: 'success', icon: ShoppingCart })
        return item
      }),
    [notify, runExclusive],
  )

  const editShoppingItem = useCallback(
    (itemId, values) =>
      runExclusive(`shopping:${itemId}`, async () => {
        const item = await updateShoppingItemRecord(itemId, values)
        upserted('shoppingItems', item)
        notify({ title: 'Item updated', description: item.title, tone: 'success', icon: ShoppingCart })
        return item
      }),
    [notify, runExclusive],
  )

  /** Tick an item as bought today, or put it back on the list. */
  const toggleShoppingBought = useCallback(
    (itemId, today) =>
      runExclusive(`shopping:${itemId}`, async () => {
        const current = stateRef.current.shoppingItems.find((entry) => entry.id === itemId)
        if (!current) return undefined
        const item = await setShoppingItemBought(itemId, current.boughtOn ? null : today)
        upserted('shoppingItems', item)
        notify(
          item.boughtOn
            ? { title: 'Bought', description: `${item.title}. It stays in Shopped with today’s date.`, tone: 'success', icon: ShoppingBag }
            : { title: 'Back on your list', description: item.title, icon: Undo2 },
        )
        return item
      }),
    [notify, runExclusive],
  )

  const removeShoppingItem = useCallback(
    (itemId) =>
      runExclusive(`shopping:${itemId}`, async () => {
        const item = stateRef.current.shoppingItems.find((entry) => entry.id === itemId)
        await deleteShoppingItem(itemId)
        removed('shoppingItems', itemId)
        notify({ title: 'Item deleted', description: item?.title, icon: Trash2 })
        return true
      }),
    [notify, runExclusive],
  )

  // ------------------------------------------------------------- Burn Rate
  // Spending earns no XP: it's a diary, not a goal.

  const addExpense = useCallback(
    (values) =>
      runExclusive('expenses:create', async () => {
        const expense = await createExpense(values)
        upserted('expenses', expense)
        notify({ title: 'Added to Burn Rate', description: describeExpense(expense, stateRef.current.profile), tone: 'success', icon: Flame })
        return expense
      }),
    [notify, runExclusive],
  )

  const editExpense = useCallback(
    (expenseId, values) =>
      runExclusive(`expenses:${expenseId}`, async () => {
        const expense = await updateExpense(expenseId, values)
        upserted('expenses', expense)
        notify({ title: 'Spend updated', description: describeExpense(expense, stateRef.current.profile), tone: 'success', icon: Flame })
        return expense
      }),
    [notify, runExclusive],
  )

  const removeExpense = useCallback(
    (expenseId) =>
      runExclusive(`expenses:${expenseId}`, async () => {
        const expense = stateRef.current.expenses.find((entry) => entry.id === expenseId)
        await deleteExpense(expenseId)
        removed('expenses', expenseId)
        notify({ title: 'Spend deleted', description: expense ? describeExpense(expense, stateRef.current.profile) : undefined, icon: Trash2 })
        return true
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

  const setCurrency = useCallback(
    (currency) =>
      runExclusive('profile:currency', async () => {
        if (!CURRENCIES.some((option) => option.code === currency)) return
        dispatch({ type: 'profile/updated', profile: { currency } })
        await updateProfile({ currency })
        notify({ title: 'Currency changed', description: CURRENCIES.find((option) => option.code === currency).label, icon: Coins })
      }),
    [notify, runExclusive],
  )

  /**
   * Change the account's reminder choices (`isOn`, `leadMinutes`, `includeClasses`).
   * They live in the profile, so every device shares them. Resolves true when saved.
   */
  const setReminderSettings = useCallback(
    (patch) =>
      runExclusive('profile:reminders', async () => {
        const reminders = { ...getReminderSettings(stateRef.current.profile), ...patch }
        if (!REMINDER_LEAD_OPTIONS.includes(reminders.leadMinutes)) return false
        dispatch({ type: 'profile/updated', profile: { reminders } })
        await updateProfile({ reminders })
        return true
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

  const startFresh = useCallback(
    () =>
      runExclusive('data:reset', async () => {
        const data = await clearAllData()
        dispatch({ type: 'data/loaded', data })
        notify({ title: 'Your planner is empty', description: 'Add your classes, exams and tasks to begin.', icon: Eraser })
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
      stopFixedEvent,
      removeFixedEvent,
      addEvent,
      editEvent,
      removeEvent,
      importReviewedItems,
      addShoppingItem,
      editShoppingItem,
      toggleShoppingBought,
      removeShoppingItem,
      addExpense,
      editExpense,
      removeExpense,
      setTheme,
      setCurrency,
      setReminderSettings,
      resetSampleData,
      startFresh,
    }),
    [
      toggleTask,
      addTask,
      editTask,
      removeTask,
      toggleHabitCheckIn,
      addFixedEvent,
      editFixedEvent,
      stopFixedEvent,
      removeFixedEvent,
      addEvent,
      editEvent,
      removeEvent,
      importReviewedItems,
      addShoppingItem,
      editShoppingItem,
      toggleShoppingBought,
      removeShoppingItem,
      addExpense,
      editExpense,
      removeExpense,
      setTheme,
      setCurrency,
      setReminderSettings,
      resetSampleData,
      startFresh,
    ],
  )

  return (
    <AppActionsContext.Provider value={actions}>
      <AppStateContext.Provider value={state}>{children}</AppStateContext.Provider>
    </AppActionsContext.Provider>
  )
}
