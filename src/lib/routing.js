/**
 * The router basename for a build served from `baseUrl` (Vite's BASE_URL,
 * e.g. "/SatsOps/"). GitHub Pages also answers "/satsops/", so the prefix is
 * matched without case and taken from the address as typed; otherwise the
 * router would match no route.
 */
export function resolveBasename(baseUrl, pathname) {
  const base = baseUrl.replace(/\/+$/, '')
  if (!base) return '/'
  const prefix = pathname.slice(0, base.length)
  const isAtBase = prefix.toLowerCase() === base.toLowerCase() && /^(\/|$)/.test(pathname.slice(base.length))
  return isAtBase ? prefix : base
}
