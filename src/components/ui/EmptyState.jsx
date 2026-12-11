import { cn } from '../../lib/cn.js'

export function EmptyState({ icon: Icon, title, description, children, className }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-10 text-center', className)}>
      {Icon && (
        <span className="mb-3 grid size-10 place-items-center rounded-xl bg-surface-muted text-ink-subtle">
          <Icon size={20} aria-hidden="true" />
        </span>
      )}
      <p className="text-sm font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] text-ink-muted">{description}</p>}
      {children}
    </div>
  )
}
