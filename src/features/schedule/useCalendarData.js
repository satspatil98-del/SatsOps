import { findFreeSlots, getDayAgenda, getDayMarkers, mergeWithFreeTime, summarizeDay } from '../../lib/calendar.js'
import { useEvents, useFixedEvents, useProfile, useScheduleBlocks, useTasks } from '../../state/hooks.js'

const END_OF_DAY = 24 * 60

/**
 * Everything the calendar shows, read from app state, with helpers that
 * build one day's plan or markers on demand.
 */
export function useCalendarData({ today, nowMinutes }) {
  const fixedEvents = useFixedEvents()
  const events = useEvents()
  const tasks = useTasks()
  const scheduleBlocks = useScheduleBlocks()
  const { dayStart, dayEnd } = useProfile()
  const source = { fixedEvents, events, tasks, scheduleBlocks }

  /** Agenda, free time (none in the past; from now on today), merged entries and summary for one date. */
  const getDayPlan = (dateKey) => {
    const agenda = getDayAgenda({ ...source, dateKey, today })
    const fromMinutes = dateKey < today ? END_OF_DAY : dateKey === today ? nowMinutes : 0
    const freeSlots = findFreeSlots(agenda.timed, { dayStart, dayEnd, fromMinutes })
    return { agenda, freeSlots, entries: mergeWithFreeTime(agenda.timed, freeSlots), summary: summarizeDay(agenda, freeSlots) }
  }

  return {
    ...source,
    dayStart,
    dayEnd,
    getDayPlan,
    getMarkers: (dateKey) => getDayMarkers({ ...source, dateKey }),
  }
}
