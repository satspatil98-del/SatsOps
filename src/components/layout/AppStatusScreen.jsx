import { AlertTriangle } from 'lucide-react'
import { useAppActions, useAppState } from '../../state/hooks.js'
import { Button } from '../ui/Button.jsx'
import { BrandMark } from './BrandMark.jsx'

/** Full-screen loading or error state shown before data is ready. */
export function AppStatusScreen() {
  const { status, error } = useAppState()
  const { resetSampleData } = useAppActions()

  return (
    <div className="grid min-h-dvh place-items-center p-6">
      {status === 'error' ? (
        <div className="max-w-sm text-center">
          <span className="mx-auto mb-4 grid size-10 place-items-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertTriangle size={20} aria-hidden="true" />
          </span>
          <h1 className="text-base font-semibold text-ink">Your data couldn’t be loaded</h1>
          <p className="mt-1 text-sm text-ink-muted">{error}</p>
          <div className="mt-5 flex flex-col items-center gap-2">
            <Button variant="primary" onClick={() => window.location.reload()}>
              Reload
            </Button>
            <Button variant="ghost" onClick={resetSampleData}>
              Start again with sample data
            </Button>
          </div>
        </div>
      ) : (
        <div role="status" aria-label="Loading SatsOps" className="motion-safe:animate-pulse">
          <BrandMark />
        </div>
      )}
    </div>
  )
}
