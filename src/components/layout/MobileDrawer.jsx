import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { IconButton } from '../ui/IconButton.jsx'
import { Sidebar } from './Sidebar.jsx'

/** Slide-over navigation for small screens. Closes on Escape, backdrop click or navigation. */
export function MobileDrawer({ isOpen, onClose }) {
  const closeButtonRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return undefined
    closeButtonRef.current?.focus()
    const handleKeyDown = (event) => event.key === 'Escape' && onClose()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
      <div className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px] motion-safe:animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div className="absolute inset-y-0 left-0 w-[284px] max-w-[85vw] border-r border-line bg-surface shadow-raised motion-safe:animate-slide-in-left">
        <Sidebar
          onNavigate={onClose}
          headerAction={<IconButton ref={closeButtonRef} icon={X} label="Close navigation" onClick={onClose} size="sm" />}
        />
      </div>
    </div>
  )
}
