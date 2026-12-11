import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { ToastProvider } from './components/ui/toast/ToastProvider.jsx'
import { routes } from './routes.jsx'
import { AppDataProvider } from './state/AppDataProvider.jsx'
import './index.css'

const router = createBrowserRouter(routes)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <AppDataProvider>
        <RouterProvider router={router} />
      </AppDataProvider>
    </ToastProvider>
  </StrictMode>,
)
