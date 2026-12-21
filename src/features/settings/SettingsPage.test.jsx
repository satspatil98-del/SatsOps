import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderApp } from '../../test/renderApp.jsx'

const installCard = () => screen.queryByRole('region', { name: 'Install the app' })

async function openSettings() {
  renderApp('/settings')
  await screen.findByRole('heading', { level: 1, name: 'Settings' })
}

/** The browser's install offer, as Chrome sends it; `outcome` is what the person picks in its dialog. */
function offerInstall(outcome) {
  const event = new Event('beforeinstallprompt')
  event.prompt = vi.fn(async () => {})
  event.userChoice = Promise.resolve({ outcome })
  act(() => window.dispatchEvent(event))
  return event
}

function pretend(property, value) {
  const original = Object.getOwnPropertyDescriptor(window.navigator, property)
  Object.defineProperty(window.navigator, property, { value, configurable: true })
  return () => (original ? Object.defineProperty(window.navigator, property, original) : delete window.navigator[property])
}

const restores = []
afterEach(() => restores.splice(0).forEach((restore) => restore()))

// The browser's offer is kept for the whole visit (as in the app), so these run in order.
describe('Settings: Install the app', () => {
  it('renders the page, and points to the browser’s menu when there is no install dialog', async () => {
    await openSettings()
    expect(within(installCard()).getByText(/choose Install app or Add to Home screen/)).toBeTruthy()
    expect(within(installCard()).queryByRole('button')).toBeNull()
  })

  it('on an iPhone, explains Share, then Add to Home Screen', async () => {
    restores.push(pretend('userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15'))
    await openSettings()
    expect(within(installCard()).getByText(/In Safari, tap Share, then Add to Home Screen/)).toBeTruthy()
  })

  it('is hidden inside the installed app', async () => {
    const original = window.matchMedia
    window.matchMedia = (query) => ({ ...original(query), matches: query === '(display-mode: standalone)' })
    restores.push(() => (window.matchMedia = original))
    await openSettings()
    expect(installCard()).toBeNull()
  })

  it('when the browser offers it, Install app opens its dialog; saying no leaves the menu hint', async () => {
    await openSettings()
    const offer = offerInstall('dismissed')
    // The card may still be connecting to the offer's store right after the page appears.
    fireEvent.click(await within(installCard()).findByRole('button', { name: 'Install app' }))
    expect(offer.prompt).toHaveBeenCalledOnce()
    await waitFor(() => expect(within(installCard()).queryByRole('button', { name: 'Install app' })).toBeNull())
    expect(within(installCard()).getByText(/choose Install app or Add to Home screen/)).toBeTruthy()
  })

  it('once installed, says so', async () => {
    await openSettings()
    const offer = offerInstall('accepted')
    fireEvent.click(await within(installCard()).findByRole('button', { name: 'Install app' }))
    expect(offer.prompt).toHaveBeenCalledOnce()
    act(() => window.dispatchEvent(new Event('appinstalled')))
    expect(within(installCard()).getByRole('status').textContent).toBe('Installed')
    expect(within(installCard()).getByText(/Open SatsOps from your home screen or app list/)).toBeTruthy()
  })
})
