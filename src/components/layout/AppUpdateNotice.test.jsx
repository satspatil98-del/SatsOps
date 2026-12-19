import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from '../../test/renderApp.jsx'
import * as versions from '../../services/appVersionService.js'
import { UPDATE_CHECK_INTERVAL_MS, UPDATE_CHECK_MIN_GAP_MS } from '../../lib/appUpdate.js'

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

/** Opens on the live version; a newer one then comes out while the page is in use. */
async function showsNewVersionInUse(path = '/') {
  await openWithLiveBuild('aaaaaaa1111', path)
  await waitFor(() => expect(versions.fetchLiveBuild).toHaveBeenCalled())
  versions.fetchLiveBuild.mockResolvedValue('bbbbbbb2222')
  await act(() => vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS))
  await screen.findByText(NOTICE)
  expect(versions.reloadForUpdate).not.toHaveBeenCalled()
}

async function openWithLiveBuild(build, path = '/') {
  versions.fetchLiveBuild.mockResolvedValue(build)
  const result = renderApp(path)
  await screen.findByRole('heading', { level: 1 })
  return result
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true })
  versions.fetchLiveBuild.mockReset()
  versions.getRunningBuild.mockReturnValue('aaaaaaa1111')
  versions.hasTriedUpdate.mockReturnValue(false)
  versions.reloadForUpdate.mockClear()
})

afterEach(() => {
  vi.useRealTimers()
  delete document.visibilityState
})

describe('Getting every new version to open pages', () => {
  it('stays quiet while this page is the live version', async () => {
    await openWithLiveBuild('aaaaaaa1111')
    await waitFor(() => expect(versions.fetchLiveBuild).toHaveBeenCalled())
    expect(screen.queryByText(NOTICE)).toBeNull()
  })

  it('loads the new version straight away when the app is opened', async () => {
    await openWithLiveBuild('bbbbbbb2222')
    await waitFor(() => expect(versions.reloadForUpdate).toHaveBeenCalledWith('bbbbbbb2222'))
  })

  it('offers Reload when a new version comes out while the page is in use', async () => {
    await openWithLiveBuild('aaaaaaa1111')
    await waitFor(() => expect(versions.fetchLiveBuild).toHaveBeenCalled())
    versions.fetchLiveBuild.mockResolvedValue('bbbbbbb2222')
    await act(() => vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS))
    expect(await screen.findByText(NOTICE)).toBeTruthy()
    expect(versions.reloadForUpdate).not.toHaveBeenCalled() // not in the middle of using the page
    fireEvent.click(screen.getByRole('button', { name: 'Reload now' }))
    expect(versions.reloadForUpdate).toHaveBeenCalledWith('bbbbbbb2222')
  })

  it('switches by itself when the person opens another page', async () => {
    await showsNewVersionInUse()
    fireEvent.click(screen.getAllByRole('link', { name: /^Tasks/ })[0])
    await waitFor(() => expect(versions.reloadForUpdate).toHaveBeenCalledWith('bbbbbbb2222'))
  })

  it('switches when the app is brought back after a new version came out', async () => {
    await openWithLiveBuild('aaaaaaa1111')
    await waitFor(() => expect(versions.fetchLiveBuild).toHaveBeenCalled())
    act(() => setVisibility('hidden'))
    versions.fetchLiveBuild.mockResolvedValue('bbbbbbb2222')
    await act(() => vi.advanceTimersByTimeAsync(UPDATE_CHECK_MIN_GAP_MS))
    act(() => {
      // Some browsers report focus before "back in view"; both must lead to the switch.
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
      window.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(() => expect(versions.reloadForUpdate).toHaveBeenCalledWith('bbbbbbb2222'))
  })

  it('switches by itself when the app goes out of sight, but never with a form open', async () => {
    await showsNewVersionInUse('/tasks')

    fireEvent.click(screen.getByRole('button', { name: 'Add', exact: true }))
    fireEvent.click(screen.getByRole('menuitem', { name: /^Task/ }))
    const form = await screen.findByRole('dialog', { name: 'Add task' })
    fireEvent.change(within(form).getByLabelText('Title'), { target: { value: 'Half-typed task' } })
    act(() => setVisibility('hidden'))
    expect(versions.reloadForUpdate).not.toHaveBeenCalled()
    await act(async () => setVisibility('visible'))
    expect(versions.reloadForUpdate).not.toHaveBeenCalled()
    expect(within(form).getByLabelText('Title').value).toBe('Half-typed task')

    fireEvent.click(within(form).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add task' })).toBeNull())
    act(() => setVisibility('hidden'))
    expect(versions.reloadForUpdate).toHaveBeenCalledWith('bbbbbbb2222')
  })

  it('reloads only once for a version, so a page served from the browser’s cache can’t loop', async () => {
    versions.hasTriedUpdate.mockReturnValue(true)
    await openWithLiveBuild('bbbbbbb2222')
    await screen.findByText(NOTICE)
    expect(versions.reloadForUpdate).not.toHaveBeenCalled()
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
