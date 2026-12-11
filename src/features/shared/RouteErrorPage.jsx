import { Link, useRouteError } from 'react-router'
import { AlertTriangle } from 'lucide-react'
import { buttonClasses } from '../../components/ui/buttonStyles.js'

/** Last-resort error screen for errors thrown while rendering a route. */
export function RouteErrorPage() {
  const error = useRouteError()
  const message = error instanceof Error ? error.message : 'An unexpected error occurred.'

  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="max-w-sm">
        <span className="mx-auto mb-4 grid size-10 place-items-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertTriangle size={20} aria-hidden="true" />
        </span>
        <h1 className="text-base font-semibold text-ink">Something went wrong</h1>
        <p className="mt-1 text-sm text-ink-muted">{message}</p>
        <Link to="/" reloadDocument className={buttonClasses({ variant: 'primary', className: 'mt-5' })}>
          Reload the dashboard
        </Link>
      </div>
    </div>
  )
}
