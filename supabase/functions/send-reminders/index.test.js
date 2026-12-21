// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import {
  base64UrlDecode,
  base64UrlEncode,
  createVapidKeys,
  describeReminder,
  encryptMessage,
  handleRequest,
  timeToLive,
  vapidAuthorization,
} from './index.js'

const { subtle } = globalThis.crypto
const NOW = Date.UTC(2026, 11, 21, 5, 15) // 10:45 in India is 05:15 UTC; this is 30 minutes before

describe('base64url', () => {
  it('round-trips bytes without padding or + and /', () => {
    const bytes = Uint8Array.from([251, 255, 0, 1, 2])
    expect(base64UrlEncode(bytes)).toBe('-_8AAQI')
    expect([...base64UrlDecode('-_8AAQI')]).toEqual([...bytes])
  })
})

describe('encryptMessage', () => {
  // RFC 8291, appendix A: with these keys, secret and salt the message must be exactly this.
  const RFC = {
    plaintext: 'When I grow up, I want to be a watermelon',
    asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
    uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    salt: 'DGv6ra1nlYgDCS1FRnbzlw',
    body:
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_' +
      'yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  }

  it('produces the RFC 8291 example byte for byte', async () => {
    const point = base64UrlDecode(RFC.asPublic)
    const jwk = { kty: 'EC', crv: 'P-256', x: base64UrlEncode(point.slice(1, 33)), y: base64UrlEncode(point.slice(33)) }
    const serverKeys = {
      publicKey: await subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, true, []),
      privateKey: await subtle.importKey('jwk', { ...jwk, d: RFC.asPrivate }, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']),
    }
    const body = await encryptMessage({ p256dh: RFC.uaPublic, auth: RFC.auth }, RFC.plaintext, {
      salt: base64UrlDecode(RFC.salt),
      serverKeys,
    })
    expect(base64UrlEncode(body)).toBe(RFC.body)
  })

  it('uses a fresh salt and key for every message', async () => {
    const device = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
    const subscription = {
      p256dh: base64UrlEncode(await subtle.exportKey('raw', device.publicKey)),
      auth: base64UrlEncode(crypto.getRandomValues(new Uint8Array(16))),
    }
    const [first, second] = await Promise.all([encryptMessage(subscription, 'hi'), encryptMessage(subscription, 'hi')])
    expect(base64UrlEncode(first.slice(0, 16))).not.toBe(base64UrlEncode(second.slice(0, 16)))
    // salt (16) + record size (4) + key length (1) + key (65) + "hi" + delimiter + tag (16)
    expect(first).toHaveLength(16 + 4 + 1 + 65 + 3 + 16)
  })
})

describe('vapidAuthorization', () => {
  it('signs a token for the push service’s origin with the public key alongside', async () => {
    const keys = await createVapidKeys()
    expect(base64UrlDecode(keys.publicKey)).toHaveLength(65)
    expect(base64UrlDecode(keys.privateKey)).toHaveLength(32)

    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', keys, NOW)
    const [, token, publicKey] = header.match(/^vapid t=([^,]+), k=(.+)$/)
    expect(publicKey).toBe(keys.publicKey)
    const [head, claims, signature] = token.split('.')
    expect(JSON.parse(new TextDecoder().decode(base64UrlDecode(head)))).toEqual({ typ: 'JWT', alg: 'ES256' })
    expect(JSON.parse(new TextDecoder().decode(base64UrlDecode(claims)))).toEqual({
      aud: 'https://fcm.googleapis.com',
      exp: NOW / 1000 + 12 * 60 * 60,
      sub: 'https://satspatil98-del.github.io/SatsOps/',
    })
    const verifyKey = await subtle.importKey('raw', base64UrlDecode(keys.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    const isValid = await subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      verifyKey,
      base64UrlDecode(signature),
      new TextEncoder().encode(`${head}.${claims}`),
    )
    expect(isValid).toBe(true)
  })
})

describe('describeReminder and timeToLive', () => {
  const at = (minutes) => new Date(NOW + minutes * 60_000).toISOString()

  it('says how soon it starts, in front of the app’s details', () => {
    expect(describeReminder({ startsAt: at(30), body: '10:45 am · Room 312' }, NOW)).toBe('In 30 minutes · 10:45 am · Room 312')
    expect(describeReminder({ startsAt: at(60), body: 'x' }, NOW)).toBe('In 1 hour · x')
    expect(describeReminder({ startsAt: at(1), body: 'x' }, NOW)).toBe('Starting now · x')
    expect(describeReminder({ startsAt: at(15), body: '' }, NOW)).toBe('In 15 minutes')
    expect(describeReminder({ startsAt: null, body: 'A test' }, NOW)).toBe('A test')
  })

  it('lets an offline device get it until the start, for 1 minute to 1 hour', () => {
    expect(timeToLive({ startsAt: at(30) }, NOW)).toBe(1800)
    expect(timeToLive({ startsAt: at(0.5) }, NOW)).toBe(60)
    expect(timeToLive({ startsAt: at(90) }, NOW)).toBe(3600)
    expect(timeToLive({ startsAt: null }, NOW)).toBe(3600)
  })
})

describe('handleRequest', () => {
  const ENV = { url: 'https://project.supabase.co', apiKey: 'sb_publishable_abc' }
  const request = (headers = { 'x-satsops-job-key': 'job' }, method = 'POST') => new Request('https://fn.example/', { method, headers })

  async function makeDevice() {
    const keys = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
    return base64UrlEncode(await subtle.exportKey('raw', keys.publicKey))
  }

  /** A fake network: the Data API answers `rpc`, push services answer by endpoint. */
  function fakeFetch({ rpc, push = () => new Response(null, { status: 201 }) }) {
    return vi.fn(async (url, init) => {
      const match = String(url).match(/\/rest\/v1\/rpc\/(\w+)$/)
      if (match) {
        const result = await rpc(match[1], JSON.parse(init.body), init.headers)
        return result instanceof Response ? result : new Response(JSON.stringify(result), { status: 200 })
      }
      return push(String(url), init)
    })
  }

  it('turns away calls without the job key or that the database refuses', async () => {
    expect((await handleRequest(request({}), { env: ENV })).status).toBe(401)
    expect((await handleRequest(request(undefined, 'GET'), { env: ENV })).status).toBe(405)
    const fetchImpl = fakeFetch({ rpc: () => new Response('{"message":"Not allowed."}', { status: 401 }) })
    const response = await handleRequest(request({ 'x-satsops-job-key': 'wrong' }), { env: ENV, fetchImpl })
    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ error: 'Not allowed.' })
  })

  it('makes and saves the key pair on its first run, without sending anything', async () => {
    let saved = null
    const fetchImpl = fakeFetch({
      rpc: (name, args) => {
        if (name === 'claim_due_reminders') return { publicKey: null, privateKey: null, reminders: [] }
        saved = { name, args }
        return null
      },
    })
    const response = await handleRequest(request(), { env: ENV, fetchImpl })
    expect(await response.json()).toEqual({ sent: 0, failed: 0, forgotten: 0, keysCreated: true })
    expect(saved.name).toBe('save_push_keys')
    expect(saved.args.p_job_key).toBe('job')
    expect(base64UrlDecode(saved.args.p_public_key)).toHaveLength(65)
  })

  it('sends each due reminder to every device and forgets devices that are gone', async () => {
    const keys = await createVapidKeys()
    const devices = [
      { endpoint: 'https://push.example/live', p256dh: await makeDevice(), auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
      { endpoint: 'https://push.example/gone', p256dh: await makeDevice(), auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
      { endpoint: 'https://push.example/busy', p256dh: await makeDevice(), auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
    ]
    const calls = []
    const fetchImpl = fakeFetch({
      rpc: (name, args, headers) => {
        calls.push({ name, args, headers })
        if (name !== 'claim_due_reminders') return null
        return {
          ...keys,
          reminders: [
            {
              key: 'event:e1@2026-12-21',
              title: 'Pre-Placement Talk',
              body: '10:45 am · Room 312',
              url: 'schedule?view=day&date=2026-12-21',
              startsAt: new Date(NOW + 30 * 60_000).toISOString(),
              devices,
            },
          ],
        }
      },
      push: (url) => new Response(null, { status: url.endsWith('gone') ? 410 : url.endsWith('busy') ? 429 : 201 }),
    })
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const response = await handleRequest(request(), { env: ENV, fetchImpl, nowMs: () => NOW })
    expect(await response.json()).toEqual({ sent: 1, failed: 1, forgotten: 1 })
    expect(errors).toHaveBeenCalledWith('Some reminders were not delivered:', 'push.example 429')
    errors.mockRestore()

    const pushCall = fetchImpl.mock.calls.find(([url]) => url === 'https://push.example/live')[1]
    expect(pushCall.method).toBe('POST')
    expect(pushCall.headers).toMatchObject({ 'Content-Encoding': 'aes128gcm', TTL: '1800', Urgency: 'high' })
    expect(pushCall.headers.Authorization).toMatch(new RegExp(`^vapid t=.+, k=${keys.publicKey}$`))
    expect(calls.map((call) => call.name)).toEqual(['claim_due_reminders', 'forget_push_devices'])
    expect(calls[1].args).toEqual({ p_job_key: 'job', p_endpoints: ['https://push.example/gone'] })
    // A publishable (sb_) key goes only in `apikey`.
    expect(calls[0].headers).toEqual({ apikey: 'sb_publishable_abc', 'Content-Type': 'application/json' })
  })

  it('sends an older JWT key as a bearer token too, and prefers the job’s own apikey header', async () => {
    const seen = []
    const fetchImpl = fakeFetch({
      rpc: (_name, _args, headers) => {
        seen.push(headers)
        return { publicKey: 'x', privateKey: 'y', reminders: [] }
      },
    })
    await handleRequest(request(), { env: { ...ENV, apiKey: 'eyJhbGciOi.jwt.key' }, fetchImpl })
    await handleRequest(request({ 'x-satsops-job-key': 'job', apikey: 'sb_publishable_from_job' }), { env: { ...ENV, apiKey: '' }, fetchImpl })
    expect(seen[0]).toMatchObject({ apikey: 'eyJhbGciOi.jwt.key', Authorization: 'Bearer eyJhbGciOi.jwt.key' })
    expect(seen[1]).toEqual({ apikey: 'sb_publishable_from_job', 'Content-Type': 'application/json' })
  })
})
