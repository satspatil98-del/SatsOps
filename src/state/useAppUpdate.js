import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { isNewerBuild, shouldReloadForUpdate, UPDATE_CHECK_INTERVAL_MS, UPDATE_CHECK_MIN_GAP_MS } from '../lib/appUpdate.js'
import { fetchLiveBuild, getRunningBuild, hasTriedUpdate, reloadForUpdate } from '../services/appVersionService.js'

const hasOpenDialog = () => Boolean(document.querySelector('dialog[open]'))

/**
 * Keeps an open page on the live version. It checks version.json when the page
 * opens, when it comes back into view or online, and every 5 minutes while
 * visible. When a newer version is live it reloads at the first safe moment:
 * when the person opens another page, or when the app goes out of sight, never
 * with a dialog open. Until then `isAvailable` lets the page offer Reload.
 */
export function useAppUpdate() {
  const runningBuild = getRunningBuild()
  const [liveBuild, setLiveBuild] = useState(null)
  const isAvailable = isNewerBuild(runningBuild, liveBuild)
  const { pathname } = useLocation()

  useEffect(() => {
    if (runningBuild === 'dev') return undefined
    let isStopped = false
    let lastCheckAt = 0
    const check = async () => {
      if (Date.now() - lastCheckAt < UPDATE_CHECK_MIN_GAP_MS) return
      lastCheckAt = Date.now()
      const build = await fetchLiveBuild()
      if (!isStopped && build) setLiveBuild(build)
    }
    const checkIfVisible = () => document.visibilityState === 'visible' && check()
    check()
    document.addEventListener('visibilitychange', checkIfVisible)
    window.addEventListener('focus', checkIfVisible)
    window.addEventListener('online', checkIfVisible)
    const interval = setInterval(checkIfVisible, UPDATE_CHECK_INTERVAL_MS)
    return () => {
      isStopped = true
      document.removeEventListener('visibilitychange', checkIfVisible)
      window.removeEventListener('focus', checkIfVisible)
      window.removeEventListener('online', checkIfVisible)
      clearInterval(interval)
    }
  }, [runningBuild])

  const applyIfSafe = useCallback(
    (moment) => {
      if (isAvailable && shouldReloadForUpdate({ moment, hasOpenDialog: hasOpenDialog(), alreadyTried: hasTriedUpdate(liveBuild) })) {
        reloadForUpdate(liveBuild)
      }
    },
    [isAvailable, liveBuild],
  )

  // Out of sight: switch now, so the person comes back to the new version.
  useEffect(() => {
    if (!isAvailable) return undefined
    const handleHidden = () => document.visibilityState === 'hidden' && applyIfSafe('hidden')
    document.addEventListener('visibilitychange', handleHidden)
    return () => document.removeEventListener('visibilitychange', handleHidden)
  }, [isAvailable, applyIfSafe])

  // Another page opened (not a change within the page, like the calendar's date): load it fresh.
  const lastPathname = useRef(pathname)
  useEffect(() => {
    if (pathname === lastPathname.current) return
    lastPathname.current = pathname
    applyIfSafe('navigated')
  }, [pathname, applyIfSafe])

  const reload = useCallback(() => reloadForUpdate(liveBuild), [liveBuild])
  return { isAvailable, reload }
}
