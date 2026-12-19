/**
 * How SatsOps can be added to this device's home screen:
 * - 'app': already running as the installed app (or the Play Store app): nothing to offer
 * - 'installed': installed from this browser tab just now
 * - 'prompt': the browser offers its install dialog, so an Install button can open it
 * - 'ios': iPhone and iPad have no install dialog; Safari's Share menu has Add to Home Screen
 * - 'manual': any other browser; its menu may have Install app or Add to Home screen
 */
export function getInstallMode({ isStandalone, wasInstalled, canPrompt, isIos }) {
  if (isStandalone) return 'app'
  if (wasInstalled) return 'installed'
  if (canPrompt) return 'prompt'
  if (isIos) return 'ios'
  return 'manual'
}

/** iPhone, iPod or iPad (iPadOS reports itself as a Mac with a touch screen). */
export function isIosDevice({ userAgent = '', platform = '', maxTouchPoints = 0 } = {}) {
  return /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)
}
