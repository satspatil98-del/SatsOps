import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useMediaQuery } from '../../hooks/useMediaQuery.js'
import { isCalendarView, isValidDateKey, shiftDate } from '../../lib/calendar.js'

export const WIDE_QUERY = '(min-width: 768px)'

/**
 * The calendar's view and date, kept in the URL (`?view=week&date=2026-12-11`)
 * so a refresh or a shared link opens the same place. Without a `view`,
 * tablets and desktops open the week and phones open the day. Without a
 * `date`, the calendar follows today.
 */
export function useCalendarNavigation(today) {
  const [searchParams, setSearchParams] = useSearchParams()
  const isWide = useMediaQuery(WIDE_QUERY)
  // -1 or 1 when moving back or forward in time, for the slide animation.
  const [direction, setDirection] = useState(0)
  // The router applies URL changes asynchronously. Until the page re-renders,
  // further moves (a held arrow key) build on the last one requested.
  const requested = useRef(null)

  const viewParam = searchParams.get('view')
  const dateParam = searchParams.get('date')
  const view = isCalendarView(viewParam) ? viewParam : isWide ? 'week' : 'day'
  const date = isValidDateKey(dateParam) ? dateParam : today

  useEffect(() => {
    requested.current = null
  }, [view, date])

  /** Move to the position `getNext(current)` returns ({ view?, date? }). */
  const go = (getNext) => {
    const current = requested.current ?? { view, date }
    const next = { ...current, ...getNext(current) }
    requested.current = next
    setDirection(next.view !== current.view ? 0 : next.date > current.date ? 1 : next.date < current.date ? -1 : 0)
    const params = new URLSearchParams({ view: next.view })
    if (next.date !== today) params.set('date', next.date)
    setSearchParams(params, { replace: true })
  }

  return {
    view,
    date,
    direction,
    isWide,
    setView: (nextView) => go(() => ({ view: nextView })),
    selectDate: (nextDate, nextView) => go((current) => ({ date: nextDate, view: nextView ?? current.view })),
    step: (offset) => go((current) => ({ date: shiftDate(current.date, current.view, offset) })),
    goToday: () => go(() => ({ date: today })),
  }
}
