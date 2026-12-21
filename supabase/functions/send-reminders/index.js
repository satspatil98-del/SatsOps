/**
 * send-reminders: a Supabase Edge Function that the `satsops-send-reminders`
 * job (supabase/schema.sql) calls every minute.
 *
 * Each run claims the reminders that are due (`claim_due_reminders`), sends
 * each one to every device of its account as a Web Push message, and forgets
 * devices the push service no longer knows (`forget_push_devices`). On its very
 * first run it makes the VAPID key pair that signs every message and keeps it
 * in the database (`save_push_keys`); browsers subscribe with its public half.
 *
 * Web Push is done here with WebCrypto, without libraries: a VAPID token
 * (RFC 8292, ES256) and the message encrypted for the device (RFC 8291,
 * aes128gcm). Push services only ever see the encrypted message.
 *
 * Deploy it with "Verify JWT" turned off (docs/reminders-setup.md): the job
 * proves itself with the job key in the `x-satsops-job-key` header, and every
 * database call checks that key again.
 */

/** Who runs these reminders (VAPID asks for a contact address or site). */
const SUBJECT = 'https://satspatil98-del.github.io/SatsOps/'
/** How many messages go out at the same time. */
const PARALLEL_SENDS = 20
/** Each message waits at most this long for a device that is offline. */
const MAX_TTL_SECONDS = 60 * 60

const encoder = new TextEncoder()

// ------------------------------------------------------------------ base64url

export function base64UrlEncode(bytes) {
  let binary = ''
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export function base64UrlDecode(text) {
  const base64 = text.replaceAll('-', '+').replaceAll('_', '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

// ----------------------------------------------------------------- VAPID keys

/** A new key pair: `publicKey` is the 65-byte point, `privateKey` the 32-byte "d", both base64url. */
export async function createVapidKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const publicKey = base64UrlEncode(await crypto.subtle.exportKey('raw', pair.publicKey))
  const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return { publicKey, privateKey: d }
}

function importSigningKey({ publicKey, privateKey }) {
  const point = base64UrlDecode(publicKey)
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: base64UrlEncode(point.slice(1, 33)),
    y: base64UrlEncode(point.slice(33, 65)),
    d: privateKey,
    ext: true,
  }
  return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
}

/** The `Authorization` header for one push service: `vapid t=<signed token>, k=<public key>`. */
export async function vapidAuthorization(endpoint, keys, nowMs = Date.now()) {
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(nowMs / 1000) + 12 * 60 * 60, sub: SUBJECT }
  const unsigned = `${header}.${base64UrlEncode(encoder.encode(JSON.stringify(claims)))}`
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    await importSigningKey(keys),
    encoder.encode(unsigned),
  )
  return `vapid t=${unsigned}.${base64UrlEncode(signature)}, k=${keys.publicKey}`
}

// ------------------------------------------------------ message encryption

async function hkdf(salt, secret, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

/**
 * Encrypt `text` for one device (RFC 8291, a single aes128gcm record).
 * `device` is `{ p256dh, auth }` from its subscription. Tests may pass a fixed
 * `salt` and `serverKeys` (an ECDH key pair) to compare with known output.
 */
export async function encryptMessage(device, text, { salt, serverKeys } = {}) {
  const devicePublic = base64UrlDecode(device.p256dh)
  const authSecret = base64UrlDecode(device.auth)
  const ownKeys = serverKeys ?? (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']))
  const ownPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ownKeys.publicKey))
  const deviceKey = await crypto.subtle.importKey('raw', devicePublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: deviceKey }, ownKeys.privateKey, 256))

  const keyInfo = concat(encoder.encode('WebPush: info\0'), devicePublic, ownPublic)
  const ikm = await hkdf(authSecret, shared, keyInfo, 32)
  const recordSalt = salt ?? crypto.getRandomValues(new Uint8Array(16))
  const contentKey = await hkdf(recordSalt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(recordSalt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12)

  const aesKey = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt'])
  const plaintext = concat(encoder.encode(text), new Uint8Array([2])) // 2 = the last (and only) record
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext))

  const recordSize = new Uint8Array([0, 0, 16, 0]) // 4096
  return concat(recordSalt, recordSize, new Uint8Array([ownPublic.length]), ownPublic, ciphertext)
}

/** Send one message to one device. Resolves with the push service's response. */
export async function sendPush(device, text, keys, { ttl = MAX_TTL_SECONDS, fetchImpl = fetch, nowMs = Date.now() } = {}) {
  return fetchImpl(device.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(device.endpoint, keys, nowMs),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttl),
      Urgency: 'high',
    },
    body: await encryptMessage(device, text),
  })
}

// --------------------------------------------------------------- reminders

/** 'In 30 minutes · …', 'In 1 hour · …' or 'Starting now · …' in front of the details the app wrote. */
export function describeReminder(reminder, nowMs = Date.now()) {
  if (!reminder.startsAt) return reminder.body
  const minutes = Math.round((new Date(reminder.startsAt).getTime() - nowMs) / 60_000)
  const when =
    minutes <= 1 ? 'Starting now' : minutes === 60 ? 'In 1 hour' : minutes > 60 ? `In ${Math.round(minutes / 60)} hours` : `In ${minutes} minutes`
  return reminder.body ? `${when} · ${reminder.body}` : when
}

/** How long a push service should keep trying an offline device: until the start, between 1 minute and 1 hour. */
export function timeToLive(reminder, nowMs = Date.now()) {
  if (!reminder.startsAt) return MAX_TTL_SECONDS
  const seconds = Math.floor((new Date(reminder.startsAt).getTime() - nowMs) / 1000)
  return Math.min(MAX_TTL_SECONDS, Math.max(60, seconds))
}

async function inBatches(jobs, size) {
  for (let index = 0; index < jobs.length; index += size) {
    await Promise.all(jobs.slice(index, index + size).map((job) => job()))
  }
}

function databaseCaller({ url, apiKey, fetchImpl }) {
  return async (name, args) => {
    const headers = { apikey: apiKey, 'Content-Type': 'application/json' }
    // Older projects use JWT keys, which also go in Authorization; sb_ keys don't.
    if (!apiKey.startsWith('sb_')) headers.Authorization = `Bearer ${apiKey}`
    const response = await fetchImpl(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) })
    const text = await response.text()
    if (!response.ok) {
      const error = new Error(`${name} failed (${response.status}): ${text}`)
      error.status = response.status
      throw error
    }
    return text ? JSON.parse(text) : null
  }
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/**
 * One run. `env` gives the project `url` and an `apiKey` (the request's
 * `apikey` header wins); tests pass `fetchImpl` and `nowMs`.
 */
export async function handleRequest(request, { env = readEnv(), fetchImpl = fetch, nowMs = () => Date.now() } = {}) {
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405)
  const jobKey = request.headers.get('x-satsops-job-key')
  if (!jobKey) return json({ error: 'Missing job key.' }, 401)
  const apiKey = request.headers.get('apikey') || env.apiKey
  if (!env.url || !apiKey) return json({ error: 'The project address or API key is missing.' }, 500)
  const call = databaseCaller({ url: env.url, apiKey, fetchImpl })

  let claim
  try {
    claim = await call('claim_due_reminders', { p_job_key: jobKey })
  } catch (error) {
    const isRefused = error.status === 401 || error.status === 403
    return json({ error: isRefused ? 'Not allowed.' : error.message }, isRefused ? 401 : 502)
  }

  if (!claim.publicKey) {
    const keys = await createVapidKeys()
    await call('save_push_keys', { p_job_key: jobKey, p_public_key: keys.publicKey, p_private_key: keys.privateKey })
    return json({ sent: 0, failed: 0, forgotten: 0, keysCreated: true })
  }

  const keys = { publicKey: claim.publicKey, privateKey: claim.privateKey }
  const gone = new Set()
  const failures = []
  let sent = 0
  const jobs = claim.reminders.flatMap((reminder) =>
    reminder.devices.map((device) => async () => {
      const now = nowMs()
      const message = JSON.stringify({
        title: reminder.title,
        body: describeReminder(reminder, now),
        url: reminder.url,
        tag: reminder.key,
      })
      try {
        const response = await sendPush(device, message, keys, { ttl: timeToLive(reminder, now), fetchImpl, nowMs: now })
        if (response.status === 404 || response.status === 410) gone.add(device.endpoint)
        else if (response.ok) sent += 1
        else failures.push(`${new URL(device.endpoint).host} ${response.status}`)
      } catch (error) {
        failures.push(`${new URL(device.endpoint).host} ${error.message}`)
      }
    }),
  )
  await inBatches(jobs, PARALLEL_SENDS)

  if (gone.size) await call('forget_push_devices', { p_job_key: jobKey, p_endpoints: [...gone] })
  if (failures.length) console.error('Some reminders were not delivered:', failures.join('; '))
  return json({ sent, failed: failures.length, forgotten: gone.size })
}

function readEnv() {
  const env = globalThis.Deno?.env
  if (!env) return {}
  return { url: env.get('SUPABASE_URL') ?? '', apiKey: env.get('SUPABASE_ANON_KEY') || firstPublishableKey(env) }
}

/** Newer projects list their publishable keys as JSON in SUPABASE_PUBLISHABLE_KEYS. */
function firstPublishableKey(env) {
  try {
    return Object.values(JSON.parse(env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}'))[0] ?? ''
  } catch {
    return ''
  }
}

// In Supabase (Deno) this file is the function; tests import it in Node.
if (globalThis.Deno?.serve) {
  Deno.serve((request) => handleRequest(request))
}
