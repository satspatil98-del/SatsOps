import { useRef } from 'react'

/** Horizontal distance (px) a touch must travel to count as a swipe. */
const SWIPE_DISTANCE = 50

/**
 * Touch handlers that report a mostly horizontal swipe.
 * Spread the result onto an element: `<div {...useSwipe({ onSwipeLeft, onSwipeRight })}>`.
 */
export function useSwipe({ onSwipeLeft, onSwipeRight }) {
  const start = useRef(null)

  return {
    onTouchStart(event) {
      const touch = event.touches[0]
      start.current = touch ? { x: touch.clientX, y: touch.clientY } : null
    },
    onTouchEnd(event) {
      const touch = event.changedTouches[0]
      if (!start.current || !touch) return
      const dx = touch.clientX - start.current.x
      const dy = touch.clientY - start.current.y
      start.current = null
      // Ignore short moves and vertical scrolling.
      if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return
      if (dx < 0) onSwipeLeft?.()
      else onSwipeRight?.()
    },
  }
}
