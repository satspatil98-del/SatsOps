import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { subscribeDevice, unsubscribeDevice } from './pushService.js'

// A made-up P-256 public key (65 bytes, starting with 4), as base64url.
const KEY_BYTES = Uint8Array.from({ length: 65 }, (_, index) => (index === 0 ? 4 : index))
const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const PUBLIC_KEY = toBase64Url(KEY_BYTES)

function fakeSubscription(endpoint, serverKey = KEY_BYTES) {
  return {
    endpoint,
    options: { applicationServerKey: serverKey.buffer },
    toJSON: () => ({ endpoint, keys: { p256dh: 'device-key', auth: 'device-auth' } }),
    unsubscribe: vi.fn(async () => true),
  }
}

let pushManager

beforeEach(() => {
  pushManager = { getSubscription: vi.fn(async () => null), subscribe: vi.fn() }
  const registration = { pushManager }
  vi.stubGlobal('PushManager', function PushManager() {})
  vi.stubGlobal('Notification', { permission: 'granted' })
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      register: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      getRegistration: vi.fn(async () => registration),
    },
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete navigator.serviceWorker
})

describe('subscribeDevice', () => {
  it('registers the worker under the app and returns the device’s address and keys', async () => {
    pushManager.subscribe.mockResolvedValue(fakeSubscription('https://push.example.test/a'))
    await expect(subscribeDevice(PUBLIC_KEY)).resolves.toEqual({ endpoint: 'https://push.example.test/a', p256dh: 'device-key', auth: 'device-auth' })
    expect(navigator.serviceWorker.register).toHaveBeenCalledWith('/sw.js', { scope: '/' })
    const [options] = pushManager.subscribe.mock.calls[0]
    expect(options.userVisibleOnly).toBe(true)
    expect([...options.applicationServerKey]).toEqual([...KEY_BYTES])
  })

  it('replaces a subscription made for another key', async () => {
    const old = fakeSubscription('https://push.example.test/old', new Uint8Array(65).fill(9))
    pushManager.getSubscription.mockResolvedValue(old)
    pushManager.subscribe.mockResolvedValue(fakeSubscription('https://push.example.test/new'))
    await subscribeDevice(PUBLIC_KEY)
    expect(old.unsubscribe).toHaveBeenCalledOnce()
  })

  it('keeps a subscription made for the same key', async () => {
    const same = fakeSubscription('https://push.example.test/same')
    pushManager.getSubscription.mockResolvedValue(same)
    pushManager.subscribe.mockResolvedValue(same)
    await subscribeDevice(PUBLIC_KEY)
    expect(same.unsubscribe).not.toHaveBeenCalled()
  })

  it('gives up with a clear message when the push service never answers', async () => {
    vi.useFakeTimers()
    pushManager.subscribe.mockReturnValue(new Promise(() => {}))
    const result = subscribeDevice(PUBLIC_KEY)
    const check = expect(result).rejects.toThrow('This browser’s notification service didn’t answer.')
    await vi.advanceTimersByTimeAsync(20_000)
    await check
  })
})

describe('unsubscribeDevice', () => {
  it('stops pushes and returns the address it had', async () => {
    const current = fakeSubscription('https://push.example.test/a')
    pushManager.getSubscription.mockResolvedValue(current)
    await expect(unsubscribeDevice()).resolves.toBe('https://push.example.test/a')
    expect(current.unsubscribe).toHaveBeenCalledOnce()
  })

  it('returns null when this device has no subscription', async () => {
    await expect(unsubscribeDevice()).resolves.toBeNull()
  })
})
