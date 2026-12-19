import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppRouter } from './AppRouter.jsx'
import { ToastProvider } from './components/ui/toast/ToastProvider.jsx'
import { AccountGate } from './features/account/AccountGate.jsx'
import './hooks/useInstallApp.js' // listens for the browser's install offer from the start
import { AccountProvider } from './state/AccountProvider.jsx'
import { AppDataProvider } from './state/AppDataProvider.jsx'
import './index.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <AccountProvider>
        <AccountGate>
          <AppDataProvider>
            <AppRouter />
          </AppDataProvider>
        </AccountGate>
      </AccountProvider>
    </ToastProvider>
  </StrictMode>,
)
