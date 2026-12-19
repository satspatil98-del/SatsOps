import { BUILD_ID } from '../config/supabase.js'

/**
 * Which version of SatsOps is live. Every deploy writes version.json (see
 * vite.config.js); an open page compares it with its own build.
 */

const TRIED_KEY = 'satsops:update-tried'

/** The commit id of the code running in this page ('dev' locally). */
export const getRunningBuild = () => BUILD_ID

/** The commit id of the live version, or null when it can't be read (offline, local build). */
export async function fetchLiveBuild() {
  try {
    // A new address each time, so neither the browser nor the CDN answers from a cache.
    const response = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!response.ok) return null
    const { version } = await response.json()
    return typeof version === 'string' && version ? version : null
  } catch {
    return null
  }
}

/** Whether this tab already reloaded once to get `build`. */
export function hasTriedUpdate(build) {
  try {
    return window.sessionStorage.getItem(TRIED_KEY) === build
  } catch {
    return false
  }
}

/** Reload to get `build`. Everything is already saved on the device, and sync sends what is waiting. */
export function reloadForUpdate(build) {
  try {
    window.sessionStorage.setItem(TRIED_KEY, build)
  } catch {
    // Private mode without storage: reload anyway.
  }
  window.location.reload()
}
