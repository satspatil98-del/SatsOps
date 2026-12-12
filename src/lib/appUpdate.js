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
