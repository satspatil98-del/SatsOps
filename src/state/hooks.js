import { useContext, useMemo } from 'react'
import { useNow } from '../hooks/useNow.js'
import { toDateKey } from '../lib/dates.js'
import { getLevelProgress, sumXp } from '../lib/gamification.js'
import { AppActionsContext, AppStateContext } from './appDataContext.js'

export function useAppState() {
  const state = useContext(AppStateContext)
  if (!state) throw new Error('useAppState must be used inside <AppDataProvider>.')
  return state
}

/** All user actions: tasks, habits, timetable, events, photo import, settings. See AppDataProvider. */
export function useAppActions() {
  const actions = useContext(AppActionsContext)
  if (!actions) throw new Error('useAppActions must be used inside <AppDataProvider>.')
  return actions
}

export const useProfile = () => useAppState().profile
export const useTasks = () => useAppState().tasks
export const useHabits = () => useAppState().habits
export const useGoals = () => useAppState().goals
export const useFixedEvents = () => useAppState().fixedEvents
export const useEvents = () => useAppState().events
export const useScheduleBlocks = () => useAppState().scheduleBlocks
export const useUserAchievements = () => useAppState().userAchievements

/** XP ledger plus derived totals: { events, totalXp, level, rank, xpIntoLevel, xpForNextLevel, xpRemaining, progress } */
export function useXp() {
  const events = useAppState().xpEvents
  return useMemo(() => ({ events, ...getLevelProgress(sumXp(events)) }), [events])
}

/** Today's date key, kept fresh across midnight. */
export function useToday() {
  return toDateKey(useNow())
}
