import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from '../../test/renderApp.jsx'
import * as versions from '../../services/appVersionService.js'

vi.mock('../../services/appVersionService.js', () => ({
  getRunningBuild: vi.fn(() => 'aaaaaaa1111'),
  fetchLiveBuild: vi.fn(),
  hasTriedUpdate: vi.fn(() => false),
  reloadForUpdate: vi.fn(),
}))

const NOTICE = 'A new version of SatsOps is ready'

function setVisibility(state) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

async function openWithLiveBuild(build, path = '/') {
  versions.fetchLiveBuild.mockResolvedValue(build)
  const result = renderApp(path)
  await screen.findByRole('heading', { level: 1 })
  return result
}

beforeEach(() => {
  versions.getRunningBuild.mockReturnValue('aaaaaaa1111')
  versions.hasTriedUpdate.mockReturnValue(false)
  versions.reloadForUpdate.mockClear()
})

afterEach(() => {
  delete document.visibilityState
})

describe('Getting every new version to open pages', () => {
  it('stays quiet while this page is the live version', async () => {
    await openWithLiveBuild('aaaaaaa1111')
    await waitFor(() => expect(versions.fetchLiveBuild).toHaveBeenCalled())
    expect(screen.queryByText(NOTICE)).toBeNull()
  })

  it('offers Reload when a newer version is live', async () => {
    await openWithLiveBuild('bbbbbbb2222')
    expect(await screen.findByText(NOTICE)).toBeTruthy()
    expect(versions.reloadForUpdate).not.toHaveBeenCalled() // not in the middle of using the page
    fireEvent.click(screen.getByRole('button', { name: 'Reload now' }))
    expect(versions.reloadForUpdate).toHaveBeenCalledWith('bbbbbbb2222')
  })

  it('switches by itself when the person opens another page', async () => {
    await openWithLiveBuild('bbbbbbb2222')
    await screen.findByText(NOTICE)
    fireEvent.click(screen.getAllByRole('link', { name: /^Tasks/ })[0])
    await waitFor(() => expect(versions.reloadForUpdate).toHaveBeenCalledWith('bbbbbbb2222'))
  })

  it('switches by itself when the app goes out of sight, but never with a form open', async () => {
    await openWithLiveBuild('bbbbbbb2222', '/tasks')
    await screen.findByText(NOTICE)

    fireEvent.click(screen.getByRole('button', { name: 'Add', exact: true }))
    fireEvent.click(screen.getByRole('menuitem', { name: /^Task/ }))
    const form = await screen.findByRole('dialog', { name: 'Add task' })
    fireEvent.change(within(form).getByLabelText('Title'), { target: { value: 'Half-typed task' } })
    act(() => setVisibility('hidden'))
    expect(versions.reloadForUpdate).not.toHaveBeenCalled()

    act(() => setVisibility('visible'))
    fireEvent.click(within(form).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add task' })).toBeNull())
    act(() => setVisibility('hidden'))
    expect(versions.reloadForUpdate).toHaveBeenCalledWith('bbbbbbb2222')
  })

  it('reloads only once for a version, so a page served from the browser’s cache can’t loop', async () => {
    versions.hasTriedUpdate.mockReturnValue(true)
    await openWithLiveBuild('bbbbbbb2222')
    await screen.findByText(NOTICE)
    fireEvent.click(screen.getAllByRole('link', { name: /^Tasks/ })[0])
    await screen.findByRole('heading', { level: 1, name: 'Tasks' })
    expect(versions.reloadForUpdate).not.toHaveBeenCalled()
    expect(screen.getByText(NOTICE)).toBeTruthy() // Reload is still offered
  })

  it('never checks in a local build', async () => {
    versions.getRunningBuild.mockReturnValue('dev')
    versions.fetchLiveBuild.mockClear()
    await openWithLiveBuild('bbbbbbb2222')
    expect(versions.fetchLiveBuild).not.toHaveBeenCalled()
  })
})
