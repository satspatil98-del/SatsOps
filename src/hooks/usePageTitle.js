import { useEffect } from 'react'

/** Sets the browser tab title: "<title> · SatsOps". */
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · SatsOps` : 'SatsOps'
  }, [title])
}
