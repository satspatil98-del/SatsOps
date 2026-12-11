import { useEffect } from 'react'

/** Keeps the `dark` class on <html> in sync with the chosen theme ('light' | 'dark' | 'system'). */
export function useThemeClass(theme) {
  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    const apply = () => {
      const isDark = theme === 'dark' || (theme === 'system' && Boolean(media?.matches))
      root.classList.toggle('dark', isDark)
    }

    apply()
    if (theme !== 'system' || !media) return undefined
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}
