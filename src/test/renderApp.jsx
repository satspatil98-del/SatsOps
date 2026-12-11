import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { ToastProvider } from '../components/ui/toast/ToastProvider.jsx'
import { routes } from '../routes.jsx'
import { AppDataProvider } from '../state/AppDataProvider.jsx'

/** Render the full app (providers + routes) at `path` using an in-memory router. */
export function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const result = render(
    <ToastProvider>
      <AppDataProvider>
        <RouterProvider router={router} />
      </AppDataProvider>
    </ToastProvider>,
  )
  return { ...result, router }
}
