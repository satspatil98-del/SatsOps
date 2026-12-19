/**
 * Every deploy gives the app's code files new names. A page opened before a
 * deploy still asks for the old names, which no longer exist, so loading a
 * part of the app on demand (the photo or PDF reader) fails. Each browser
 * words that failure differently.
 */
const OUTDATED_APP_PATTERNS = [
  /failed to fetch dynamically imported module/i, // Chrome, Edge, Samsung Internet
  /importing a module script failed/i, // Safari
  /error loading dynamically imported module/i, // Firefox
  /unable to preload css/i, // Vite, for a stylesheet that has gone
]

/** Whether an error means this page is older than the live app and needs a reload. */
export function isOutdatedAppError(error) {
  const message = typeof error === 'string' ? error : error?.message
  return typeof message === 'string' && OUTDATED_APP_PATTERNS.some((pattern) => pattern.test(message))
}

/** How often a visible page checks whether a newer version is live. */
export const UPDATE_CHECK_INTERVAL_MS = 5 * 60_000

/** Checks on focus or when the page comes back into view are at least this far apart. */
export const UPDATE_CHECK_MIN_GAP_MS = 60_000

/** Whether `liveBuild` (from version.json) is another build than `runningBuild`. Local builds ('dev') never update. */
export function isNewerBuild(runningBuild, liveBuild) {
  return Boolean(runningBuild && liveBuild) && runningBuild !== 'dev' && liveBuild !== 'dev' && runningBuild !== liveBuild
}

/**
 * Whether to switch to a waiting update now by reloading. Only at a moment
 * nothing can be lost: the page is out of sight ('hidden') or the person just
 * opened another page ('navigated'), with no form or dialog open. Only once per
 * version, so a page the browser still serves from its cache can't reload in a loop.
 */
export function shouldReloadForUpdate({ moment, hasOpenDialog, alreadyTried }) {
  return (moment === 'hidden' || moment === 'navigated') && !hasOpenDialog && !alreadyTried
}
