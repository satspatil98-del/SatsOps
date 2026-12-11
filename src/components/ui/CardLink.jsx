import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'

/** Small "View all →" style link for card headers. */
export function CardLink({ to, children }) {
  return (
    <Link
      to={to}
      className="group inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[13px] font-medium text-ink-muted transition-colors hover:text-brand-600 dark:hover:text-brand-300"
    >
      {children}
      <ArrowRight
        size={14}
        aria-hidden="true"
        className="transition-transform duration-150 group-hover:translate-x-0.5"
      />
    </Link>
  )
}
