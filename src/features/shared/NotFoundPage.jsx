import { Link } from 'react-router'
import { Compass } from 'lucide-react'
import { buttonClasses } from '../../components/ui/buttonStyles.js'
import { EmptyState } from '../../components/ui/EmptyState.jsx'
import { usePageTitle } from '../../hooks/usePageTitle.js'

export function NotFoundPage() {
  usePageTitle('Page not found')
  return (
    <EmptyState icon={Compass} title="Page not found" description="The page you’re looking for doesn’t exist or has moved." className="py-24">
      <Link to="/" className={buttonClasses({ variant: 'primary', className: 'mt-5' })}>
        Back to dashboard
      </Link>
    </EmptyState>
  )
}
