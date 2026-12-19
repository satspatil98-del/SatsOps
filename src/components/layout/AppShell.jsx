import { useCallback, useState } from 'react'
import { Outlet, ScrollRestoration } from 'react-router'
import { useAppState } from '../../state/hooks.js'
import { useAppUpdate } from '../../state/useAppUpdate.js'
import { AppUpdateNotice } from './AppUpdateNotice.jsx'
import { AppStatusScreen } from './AppStatusScreen.jsx'
import { MobileDrawer } from './MobileDrawer.jsx'
import { MobileTopBar } from './MobileTopBar.jsx'
import { Sidebar } from './Sidebar.jsx'
import { SkyBackdrop } from './SkyBackdrop.jsx'
import { SyncUpdateNotice } from './SyncUpdateNotice.jsx'

/**
 * Responsive application frame:
 *  < md   : top bar + slide-over drawer
 *  md–lg  : 72px icon rail
 *  ≥ lg   : 248px sidebar
 */
export function AppShell() {
  const { status } = useAppState()
  const update = useAppUpdate()
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), [])

  if (status !== 'ready') return <AppStatusScreen />

  return (
    <div className="min-h-dvh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-raised"
      >
        Skip to content
      </a>

      <SkyBackdrop className="md:left-[72px] lg:left-[248px]" />

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[72px] border-r border-line bg-surface md:block lg:hidden">
        <Sidebar isRail />
      </aside>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-line bg-surface lg:block">
        <Sidebar />
      </aside>

      <MobileTopBar onOpenMenu={() => setIsDrawerOpen(true)} />
      <MobileDrawer isOpen={isDrawerOpen} onClose={closeDrawer} />

      <div className="relative md:pl-[72px] lg:pl-[248px]">
        <main id="main-content" className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
          <SyncUpdateNotice />
          {update.isAvailable && <AppUpdateNotice onReload={update.reload} />}
          <Outlet />
        </main>
      </div>
      <ScrollRestoration />
    </div>
  )
}
