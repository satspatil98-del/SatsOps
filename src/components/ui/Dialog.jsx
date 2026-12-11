import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn.js'

const SIZES = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
}

/**
 * Modal dialog on the native <dialog> element: focus is trapped, Escape and
 * backdrop clicks close it. A centred card on larger screens, a bottom sheet on phones.
 * Children render only while open, so forms inside start fresh each time.
 */
export function Dialog({ isOpen, onClose, title, description, size = 'md', children }) {
  const ref = useRef(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (isOpen && !dialog.open) dialog.showModal()
    if (!isOpen && dialog.open) dialog.close()
  }, [isOpen])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className={cn(
        'max-h-[min(92dvh,52rem)] w-full overflow-hidden border border-line bg-surface p-0 text-ink shadow-raised backdrop:bg-zinc-950/45 backdrop:backdrop-blur-[2px]',
        'max-sm:mx-0 max-sm:mt-auto max-sm:mb-0 max-sm:max-w-none max-sm:rounded-t-2xl max-sm:border-b-0 max-sm:motion-safe:animate-sheet-in',
        'sm:m-auto sm:w-[calc(100%-2rem)] sm:rounded-2xl sm:motion-safe:animate-dialog-in',
        SIZES[size],
      )}
    >
      {isOpen && (
        <div className="flex max-h-[min(92dvh,52rem)] flex-col">
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-semibold tracking-tight text-ink">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-0.5 text-[13px] text-ink-muted">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mt-1 -mr-2 grid size-9 shrink-0 place-items-center rounded-lg text-ink-subtle transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  )
}

/** Scrollable dialog content area. */
export function DialogBody({ className, children }) {
  return <div className={cn('min-h-0 flex-1 overflow-y-auto px-5 py-5', className)}>{children}</div>
}

/** Sticky action row at the bottom of a dialog. */
export function DialogFooter({ className, children }) {
  return (
    <footer
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-muted/50 px-5 py-3.5 max-sm:pb-[max(0.875rem,env(safe-area-inset-bottom))]',
        className,
      )}
    >
      {children}
    </footer>
  )
}
