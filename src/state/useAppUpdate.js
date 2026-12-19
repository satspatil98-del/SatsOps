import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { isNewerBuild, shouldReloadForUpdate, UPDATE_CHECK_INTERVAL_MS, UPDATE_CHECK_MIN_GAP_MS } from '../lib/appUpdate.js'
import { fetchLiveBuild, getRunningBuild, hasTriedUpdate, reloadForUpdate } from '../services/appVersionService.js'

const hasOpenDialog = () => Boolean(document.querySelector('dialog[open]'))

/**
 * Keeps the app on the live version, reloading only when there is a newer one.
 * It checks version.json when the app is opened or brought back into view (and
 * switches straight away), and every 5 minutes or on focus while in use (and
 * then switches at the next safe moment: another page opened, or the app out
 * of sight). Never with a dialog open. Until then `isAvailable` lets the page
 * offer Reload.
 */
export function useAppUpdate() {
  const runningBuild = getRunningBuild()
  const [liveBuild, setLiveBuild] = useState(null)
  const liveBuildRef = useRef(null)
  const isAvailable = isNewerBuild(runningBuild, liveBuild)
  const { pathname } = useLocation()

  const applyIfSafe = useCallback(
    (build, moment) => {
      if (!isNewerBuild(runningBuild, build)) return
      if (shouldReloadForUpdate({ moment, hasOpenDialog: hasOpenDialog(), alreadyTried: hasTriedUpdate(build) })) reloadForUpdate(build)
    },
    [runningBuild],
  )

  useEffect(() => {
    if (runningBuild === 'dev') return undefined
    let isStopped = false
    let lastCheckAt = 0
    let pending = null
    const check = async (moment) => {
      if (pending) await pending // a check is under way (focus and "back in view" come together): use its answer
      else if (Date.now() - lastCheckAt >= UPDATE_CHECK_MIN_GAP_MS) {
        lastCheckAt = Date.now()
        pending = fetchLiveBuild()
        const build = await pending
        pending = null
        if (build && !isStopped) {
          liveBuildRef.current = build
          setLiveBuild(build)
        }
      }
      if (!isStopped) applyIfSafe(liveBuildRef.current, moment)
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') check('returned')
      else applyIfSafe(liveBuildRef.current, 'hidden')
    }
    const checkInUse = () => document.visibilityState === 'visible' && check('in-use')
    check('opened')
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('focus', checkInUse)
    window.addEventListener('online', checkInUse)
    const interval = setInterval(checkInUse, UPDATE_CHECK_INTERVAL_MS)
    return () => {
      isStopped = true
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('focus', checkInUse)
      window.removeEventListener('online', checkInUse)
      clearInterval(interval)
    }
  }, [runningBuild, applyIfSafe])

  // Another page opened (not a change within the page, like the calendar's date): load it fresh.
  const lastPathname = useRef(pathname)
  useEffect(() => {
    if (pathname === lastPathname.current) return
    lastPathname.current = pathname
    applyIfSafe(liveBuildRef.current, 'navigated')
  }, [pathname, applyIfSafe])

  const reload = useCallback(() => reloadForUpdate(liveBuild), [liveBuild])
  return { isAvailable, reload }
}
