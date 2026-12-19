/**
 * Colours per Cart Compass priority, matching the task priorities (P1 rose, P2
 * orange, P3 sky). Gold/amber stays reserved for XP.
 */
export const SHOPPING_PRIORITY_STYLES = Object.freeze({
  high: {
    text: 'text-rose-600 dark:text-rose-400',
    dot: 'bg-rose-500',
    ring: 'border-rose-500',
    selected: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300',
  },
  medium: {
    text: 'text-orange-600 dark:text-orange-400',
    dot: 'bg-orange-500',
    ring: 'border-orange-500',
    selected: 'border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-300',
  },
  low: {
    text: 'text-sky-600 dark:text-sky-400',
    dot: 'bg-sky-500',
    ring: 'border-sky-500',
    selected: 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300',
  },
})
