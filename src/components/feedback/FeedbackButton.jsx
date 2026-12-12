import { useState } from 'react'
import { MessageSquareText } from 'lucide-react'
import { useLocation } from 'react-router'
import { cn } from '../../lib/cn.js'
import { useAccount } from '../../state/hooks.js'
import { FeedbackDialog } from './FeedbackDialog.jsx'

/** "Send feedback" in the sidebar, for signed-in testers. In `isRail` mode only the icon shows. */
export function FeedbackButton({ isRail = false }) {
  const { status } = useAccount()
  const { pathname } = useLocation()
  const [isOpen, setIsOpen] = useState(false)

  if (status !== 'signed-in') return null

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={isRail ? 'Send feedback' : undefined}
        className={cn(
          'group relative flex items-center rounded-lg text-[13.5px] font-medium text-ink-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink',
          isRail ? 'size-10 justify-center' : 'h-9 w-full gap-2.5 px-2.5',
        )}
      >
        <MessageSquareText
          size={18}
          aria-hidden="true"
          className="shrink-0 text-ink-subtle transition-colors group-hover:text-ink-muted"
        />
        {!isRail && <span className="flex-1 truncate text-left">Send feedback</span>}
        {isRail && (
          <span
            role="tooltip"
            className="pointer-events-none absolute left-full z-20 ml-3 rounded-md bg-zinc-900 px-2 py-1 text-xs font-medium whitespace-nowrap text-white opacity-0 shadow-raised transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 dark:bg-zinc-100 dark:text-zinc-900"
          >
            Send feedback
          </span>
        )}
      </button>
      <FeedbackDialog isOpen={isOpen} onClose={() => setIsOpen(false)} page={pathname} />
    </>
  )
}
