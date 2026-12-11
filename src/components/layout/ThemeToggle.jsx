import { Moon, Sun } from 'lucide-react'
import { useMediaQuery } from '../../hooks/useMediaQuery.js'
import { useAppActions, useProfile } from '../../state/hooks.js'
import { IconButton } from '../ui/IconButton.jsx'

/** Quick light/dark switch. The full choice (incl. "System") lives in Settings. */
export function ThemeToggle({ className }) {
  const { theme } = useProfile()
  const { setTheme } = useAppActions()
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark)

  return (
    <IconButton
      icon={isDark ? Sun : Moon}
      label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      className={className}
    />
  )
}
