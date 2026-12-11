import { patchItem, readDb } from './storage.js'

/** Add or remove a check-in for `dateKey`. Resolves with the updated habit. */
export async function setHabitCheckIn(habitId, dateKey, isCheckedIn) {
  const habit = readDb()?.habits.find((item) => item.id === habitId)
  if (!habit) throw new Error(`Habit ${habitId} not found.`)
  const log = new Set(habit.log)
  if (isCheckedIn) log.add(dateKey)
  else log.delete(dateKey)
  return patchItem('habits', habitId, { log: [...log].sort() })
}
