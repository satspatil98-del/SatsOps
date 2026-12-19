import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from '../../test/renderApp.jsx'

const sync = vi.hoisted(() => ({ state: 'off', lastSyncedAt: null, message: null }))

vi.mock('../../services/syncService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getSyncStatus: () => sync,
}))

describe('SyncUpdateNotice', () => {
  it('asks for a reload on every page when an update has stopped sync on this device', async () => {
    sync.state = 'outdated'
    renderApp('/shopping')
    await screen.findByRole('heading', { level: 1, name: 'Cart Compass' })
    const notice = screen.getByText('SatsOps has been updated').closest('[role="status"]')
    expect(notice.textContent).toContain('it has stopped syncing')
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeTruthy()
  })

  it('stays out of the way otherwise', async () => {
    sync.state = 'synced'
    renderApp('/shopping')
    await screen.findByRole('heading', { level: 1, name: 'Cart Compass' })
    expect(screen.queryByText('SatsOps has been updated')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Reload page' })).toBeNull()
  })
})
