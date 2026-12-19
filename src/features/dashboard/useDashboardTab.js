import { useCallback, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router'
import { DEFAULT_DASHBOARD_TAB, isDashboardTab } from './dashboardTabs.js'

/**
 * The dashboard tab chosen on phones and tablets, kept in the URL
 * (`/?tab=week`) so a refresh, an app update or the Back button returns to
 * it. "Your day" is the default and leaves the URL clean.
 */
export function useDashboardTab() {
  const [searchParams, setSearchParams] = useSearchParams()
  const param = searchParams.get('tab')
  const tab = isDashboardTab(param) ? param : DEFAULT_DASHBOARD_TAB
  // The router applies URL changes asynchronously. Until the page re-renders,
  // further moves (quick arrow keys or swipes) build on the last one requested.
  const requested = useRef(null)

  useEffect(() => {
    requested.current = null
  }, [tab])

  const setTab = useCallback(
    (next) => {
      requested.current = next
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current)
          if (next === DEFAULT_DASHBOARD_TAB) params.delete('tab')
          else params.set('tab', next)
          return params
        },
        // Switching tabs keeps the page where it is.
        { replace: true, preventScrollReset: true },
      )
    },
    [setSearchParams],
  )

  /** The tab to build on: the last one asked for, or the one showing. */
  const getCurrent = useCallback(() => requested.current ?? tab, [tab])

  return { tab, setTab, getCurrent }
}
