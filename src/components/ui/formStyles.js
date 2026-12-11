/** Shared look for text inputs, selects and textareas. */
export const INPUT_CLASSES =
  'block w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink shadow-card transition-[border-color,box-shadow] duration-150 placeholder:text-ink-subtle hover:border-line-strong focus:border-brand-500 focus:ring-3 focus:ring-brand-500/20 focus:outline-none aria-invalid:border-rose-500 aria-invalid:ring-rose-500/15 disabled:opacity-60 dark:[color-scheme:dark]'

export const errorId = (id) => `${id}-error`
export const hintId = (id) => `${id}-hint`
