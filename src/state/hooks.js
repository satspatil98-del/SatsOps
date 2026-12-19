import { useContext, useMemo } from 'react'
import { useNow } from '../hooks/useNow.js'
import { toDateKey } from '../lib/dates.js'
import { getLevelProgress, sumXp } from '../lib/gamification.js'
import { getCurrency } from '../lib/money.js'
import { AccountContext } from './accountContext.js'
import { AppActionsContext, AppStateContext } from './appDataContext.js'

export function useAppState() {
  const state = useContext(AppStateContext)
  if (!state) throw new Error('useAppState must be used inside <AppDataProvider>.')
  return state
}

/** All user actions: tasks, habits, timetable, events, photo import, Cart Compass, settings. See AppDataProvider. */
export function useAppActions() {
  const actions = useContext(AppActionsContext)
  if (!actions) throw new Error('useAppActions must be used inside <AppDataProvider>.')
  return actions
}

/** Sign-in state ('disabled' | 'loading' | 'signed-out' | 'signed-in'), the account and account actions. See AccountProvider. */
export function useAccount() {
  const account = useContext(AccountContext)
  if (!account) throw new Error('useAccount must be used inside <AccountProvider>.')
  return account
}

export const useProfile = () => useAppState().profile
export const useTasks = () => useAppState().tasks
export const useHabits = () => useAppState().habits
export const useGoals = () => useAppState().goals
export const useFixedEvents = () => useAppState().fixedEvents
export const useEvents = () => useAppState().events
export const useScheduleBlocks = () => useAppState().scheduleBlocks
export const useUserAchievements = () => useAppState().userAchievements
export const useShoppingItems = () => useAppState().shoppingItems
export const useExpenses = () => useAppState().expenses

/** The currency amounts are shown in: the profile's choice, rupees by default. */
export const useCurrency = () => getCurrency(useAppState().profile)

/** XP ledger plus derived totals: { events, totalXp, level, rank, xpIntoLevel, xpForNextLevel, xpRemaining, progress } */
export function useXp() {
  const events = useAppState().xpEvents
  return useMemo(() => ({ events, ...getLevelProgress(sumXp(events)) }), [events])
}

/** Today's date key, kept fresh across midnight. */
export function useToday() {
  return toDateKey(useNow())
}
