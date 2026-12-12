import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { ToastProvider } from '../components/ui/toast/ToastProvider.jsx'
import { AccountGate } from '../features/account/AccountGate.jsx'
import { routes } from '../routes.jsx'
import { AccountProvider } from '../state/AccountProvider.jsx'
import { AppDataProvider } from '../state/AppDataProvider.jsx'

/**
 * Render the full app (providers + routes) at `path` using an in-memory router.
 * Without a Supabase project (as in tests) the account gate opens straight to
 * the app; mock services/authService.js to test sign-in.
 */
export function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const result = render(
    <ToastProvider>
      <AccountProvider>
        <AccountGate>
          <AppDataProvider>
            <RouterProvider router={router} />
          </AppDataProvider>
        </AccountGate>
      </AccountProvider>
    </ToastProvider>,
  )
  return { ...result, router }
}
