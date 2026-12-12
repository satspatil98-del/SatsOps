import { createBrowserRouter, RouterProvider } from 'react-router'
import { resolveBasename } from './lib/routing.js'
import { routes } from './routes.jsx'

let router = null

/**
 * The browser router, created the first time the app opens rather than when
 * the page loads. After a Google sign-in that is once the address has been
 * cleaned (no ?code=…), so the router starts from the page the person was on.
 */
export function AppRouter() {
  router ??= createBrowserRouter(routes, {
    basename: resolveBasename(import.meta.env.BASE_URL, window.location.pathname),
  })
  return <RouterProvider router={router} />
}
