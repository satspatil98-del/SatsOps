import { useEffect, useState } from 'react'
import { SplashScreen } from '../../components/layout/SplashScreen.jsx'
import { useAccount } from '../../state/hooks.js'
import { OnboardingScreen } from './OnboardingScreen.jsx'
import { SignInScreen } from './SignInScreen.jsx'

/** Opens the signed-in account's planner on this device, or sets one up first. */
function AccountWorkspace({ children }) {
  const { openWorkspace } = useAccount()
  const [workspace, setWorkspace] = useState(null)

  useEffect(() => {
    let isActive = true
    openWorkspace()
      .then((result) => isActive && setWorkspace(result))
      .catch(() => isActive && setWorkspace({ hasPlanner: false, hasDevicePlanner: false }))
    return () => {
      isActive = false
    }
  }, [openWorkspace])

  if (!workspace) return <SplashScreen />
  if (!workspace.hasPlanner) {
    return (
      <OnboardingScreen
        canKeepDeviceData={workspace.hasDevicePlanner}
        onDone={() => setWorkspace({ hasPlanner: true, hasDevicePlanner: false })}
      />
    )
  }
  return children
}

/**
 * Shows the app only to signed-in people with a planner on this device.
 * Builds without accounts (tests, local development) go straight to the app.
 */
export function AccountGate({ children }) {
  const { status, account } = useAccount()

  if (status === 'disabled') return children
  if (status === 'loading') return <SplashScreen />
  if (status === 'signed-out') return <SignInScreen />
  return <AccountWorkspace key={account.id}>{children}</AccountWorkspace>
}
