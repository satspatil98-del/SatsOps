/** Visual treatment per task priority. Gold/amber is reserved for XP, so P2 uses orange. */
export const PRIORITY_STYLES = Object.freeze({
  1: { text: 'text-rose-600 dark:text-rose-400', ring: 'border-rose-500', dot: 'bg-rose-500' },
  2: { text: 'text-orange-600 dark:text-orange-400', ring: 'border-orange-500', dot: 'bg-orange-500' },
  3: { text: 'text-sky-600 dark:text-sky-400', ring: 'border-sky-500', dot: 'bg-sky-500' },
  4: { text: 'text-ink-subtle', ring: 'border-line-strong', dot: 'bg-zinc-400' },
})
