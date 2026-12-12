import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { cn } from '../../../lib/cn.js'
import { ToastContext } from './toastContext.js'

const AUTO_DISMISS_MS = 3500
const MAX_VISIBLE = 3

const TONE_STYLES = {
  neutral: 'text-ink-muted bg-surface-muted',
  xp: 'text-xp-700 bg-xp-100 dark:text-xp-300 dark:bg-xp-500/15',
  success: 'text-emerald-700 bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-500/15',
  danger: 'text-rose-700 bg-rose-100 dark:text-rose-300 dark:bg-rose-500/15',
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef(new Map())

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
    window.clearTimeout(timers.current.get(id))
    timers.current.delete(id)
  }, [])

  const notify = useCallback(
    ({ title, description, tone = 'neutral', icon }) => {
      const id = crypto.randomUUID()
      setToasts((current) => [...current, { id, title, description, tone, icon }].slice(-MAX_VISIBLE))
      timers.current.set(
        id,
        window.setTimeout(() => dismiss(id), AUTO_DISMISS_MS),
      )
      return id
    },
    [dismiss],
  )

  useEffect(() => {
    const activeTimers = timers.current
    return () => activeTimers.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6"
      >
        {toasts.map(({ id, title, description, tone, icon: Icon }) => (
          <div
            key={id}
            role="status"
            className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-line bg-surface p-3 pr-2 shadow-raised motion-safe:animate-toast-in"
          >
            {Icon && (
              <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg', TONE_STYLES[tone])}>
                <Icon size={16} aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1 py-0.5">
              <p className="text-sm font-semibold text-ink tabular">{title}</p>
              {description && <p className="mt-0.5 line-clamp-2 text-[13px] text-ink-muted">{description}</p>}
            </div>
            <button
              type="button"
              onClick={() => dismiss(id)}
              aria-label="Dismiss notification"
              className="grid size-7 shrink-0 place-items-center rounded-md text-ink-subtle transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
