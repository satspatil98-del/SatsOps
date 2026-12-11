import { useEffect, useEffectEvent } from 'react'
import { CALENDAR_VIEWS } from '../../lib/calendar.js'

const VIEW_KEYS = Object.fromEntries(CALENDAR_VIEWS.map((view) => [view.shortcut.toLowerCase(), view.value]))

function isTypingTarget(target) {
  return target instanceof HTMLElement && (target.isContentEditable || Boolean(target.closest('input, textarea, select')))
}

/**
 * Keyboard shortcuts for the calendar: T (today), ← and → (previous, next),
 * D, W and M (views). Ignored while typing, while a dialog is open and when a
 * modifier key is held.
 */
export function useCalendarShortcuts({ onToday, onStep, onView }) {
  const handleKeyDown = useEffectEvent((event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
    if (isTypingTarget(event.target)) return
    if (document.querySelector('dialog[open], [aria-modal="true"]')) return

    const key = event.key.toLowerCase()
    if (key === 'arrowleft' || key === 'arrowright') {
      // Arrow keys belong to the view switcher while it has focus.
      if (event.target instanceof HTMLElement && event.target.closest('[role="radiogroup"]')) return
      event.preventDefault()
      onStep(key === 'arrowleft' ? -1 : 1)
    } else if (key === 't') {
      onToday()
    } else if (VIEW_KEYS[key]) {
      onView(VIEW_KEYS[key])
    }
  })

  useEffect(() => {
    const listener = (event) => handleKeyDown(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}
