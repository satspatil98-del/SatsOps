import { RotateCw } from 'lucide-react'
import { useAccount } from '../../state/hooks.js'
import { Button } from '../ui/Button.jsx'

/**
 * Shown on every page when this page is an older version of SatsOps than the
 * one that last saved the account's planner: sync has stopped here until a
 * reload, so say so where it can't be missed (Settings says it too).
 */
export function SyncUpdateNotice() {
  const { syncStatus } = useAccount()
  if (syncStatus.state !== 'outdated') return null

  return (
    <div
      role="status"
      className="mb-5 flex flex-col gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 sm:flex-row sm:items-center dark:border-brand-500/25 dark:bg-brand-500/10"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <RotateCw size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-600 dark:text-brand-300" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">SatsOps has been updated</p>
          <p className="text-[13px] text-ink-muted">
            This page is an older version, so it has stopped syncing. Reload to get the latest. Your changes here are kept and sync after the
            reload.
          </p>
        </div>
      </div>
      <Button size="sm" icon={RotateCw} onClick={() => window.location.reload()} className="self-start sm:self-center">
        Reload page
      </Button>
    </div>
  )
}
