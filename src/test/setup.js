import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { selectStorageAccount } from '../services/storage.js'

// Tests that run outside a page (`// @vitest-environment node`, such as the
// Supabase Edge Function's) skip everything below that needs one.
const hasPage = typeof window !== 'undefined'

if (hasPage) {
  // Media queries never match, so tests get the phone layout and the light
  // scheme. (jsdom's own matchMedia would measure a 1024px-wide window.)
  // A test can replace window.matchMedia to check wider layouts.
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })

  // jsdom doesn't implement scrolling (used by <ScrollRestoration>).
  window.scrollTo = () => {}

  // jsdom has <dialog> but not its modal API.
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute('open', '')
    }
    HTMLDialogElement.prototype.close = function close() {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
  }

  afterEach(() => {
    cleanup()
    selectStorageAccount(null)
    window.localStorage.clear()
    document.documentElement.classList.remove('dark')
  })
}
