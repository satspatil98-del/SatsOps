import { cn } from '../../lib/cn.js'

export function Card({ as: Component = 'section', className, children, ...props }) {
  return (
    <Component
      className={cn(
        'rounded-xl border border-line bg-surface shadow-card motion-safe:animate-fade-in-up',
        className,
      )}
      {...props}
    >
      {children}
    </Component>
  )
}

/** Standard card header: icon + title (+ optional meta text) on the left, an action on the right. */
export function CardHeader({ icon: Icon, title, meta, action, titleId, className }) {
  return (
    <header className={cn('flex items-center justify-between gap-3 px-5 pt-4 pb-3', className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {Icon && <Icon size={16} className="shrink-0 text-ink-subtle" aria-hidden="true" />}
        <h2 id={titleId} className="shrink-0 text-sm font-semibold text-ink">
          {title}
        </h2>
        {meta && <span className="min-w-0 truncate text-[13px] text-ink-subtle tabular">{meta}</span>}
      </div>
      {action}
    </header>
  )
}
