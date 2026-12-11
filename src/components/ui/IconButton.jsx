import { cn } from '../../lib/cn.js'

/** Icon-only button. `label` is required for screen readers. */
export function IconButton({ icon: Icon, label, className, size = 'md', type = 'button', ...props }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'grid shrink-0 place-items-center rounded-lg text-ink-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink',
        size === 'sm' ? 'size-8' : 'size-10 md:size-9',
        className,
      )}
      {...props}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  )
}
