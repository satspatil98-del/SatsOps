import { CircleDashed, Construction } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { getNavItem } from '../../config/navigation.js'
import { usePageTitle } from '../../hooks/usePageTitle.js'

/**
 * Honest placeholder for sections scheduled in a later phase:
 * explains what's coming, with no non-functional controls.
 */
export function PlannedPage({ navKey }) {
  const item = getNavItem(navKey)
  usePageTitle(item.label)
  const Icon = item.icon

  return (
    <div className="space-y-6">
      <PageHeader title={item.label} description={item.description} />
      <Card className="overflow-hidden">
        <div className="flex flex-col items-start gap-5 p-6 sm:flex-row sm:p-8">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
            <Icon size={22} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-ink">Planned for Phase {item.phase}</h2>
              <Badge tone="neutral" icon={Construction}>
                In the roadmap
              </Badge>
            </div>
            <p className="mt-1 text-sm text-ink-muted">
              This section is being built in stages. Here is what it will include:
            </p>
            <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {item.planned.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5 text-sm text-ink-muted">
                  <CircleDashed size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-subtle" />
                  {feature}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="border-t border-line bg-surface-muted/60 px-6 py-3 text-[13px] text-ink-subtle sm:px-8">
          Your sample data is already in place. You can complete tasks and check in habits from the dashboard today.
        </p>
      </Card>
    </div>
  )
}
