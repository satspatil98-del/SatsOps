/*
 * SatsOps service worker. It does two things only: shows the reminders the
 * send-reminders function pushes (supabase/functions/send-reminders), and
 * opens SatsOps on the right page when one is tapped.
 *
 * It never caches or serves pages: everything still loads from the network,
 * so each deploy reaches people exactly as before.
 */

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

function readMessage(data) {
  if (!data) return {}
  try {
    return data.json()
  } catch {
    return { body: data.text() }
  }
}

self.addEventListener('push', (event) => {
  const message = readMessage(event.data)
  const scope = self.registration.scope
  event.waitUntil(
    self.registration.showNotification(message.title || 'SatsOps', {
      body: message.body || '',
      tag: message.tag || undefined,
      renotify: Boolean(message.tag),
      icon: new URL('icons/icon-192.png', scope).href,
      badge: new URL('icons/badge-96.png', scope).href,
      data: { url: message.url || '' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const scope = self.registration.scope
  const target = new URL(event.notification.data?.url || '', scope).href
  // Only ever open SatsOps itself.
  const url = target.startsWith(scope) ? target : scope

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find((client) => client.url.startsWith(scope))
      if (open) {
        // Each step on its own: a failed focus shouldn't stop the page moving.
        await open.focus().catch(() => {})
        const moved = await open.navigate(url).catch(() => null)
        if (moved) return
        // Not a page this worker controls: open a new one below.
      }
      await self.clients.openWindow(url)
    })(),
  )
})
