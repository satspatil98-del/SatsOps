import { NavLink } from 'react-router'
import { cn } from '../../lib/cn.js'

/**
 * One sidebar link. In `rail` mode only the icon shows, with a hover/focus tooltip.
 */
export function NavItemLink({ item, isRail = false, onNavigate }) {
  const { label, path, icon: Icon, isAvailable } = item

  return (
    <NavLink
      to={path}
      end={path === '/'}
      onClick={onNavigate}
      aria-label={isRail ? label : undefined}
      className={({ isActive }) =>
        cn(
          'group relative flex items-center rounded-lg text-[13.5px] font-medium transition-colors duration-150',
          isRail ? 'size-10 justify-center' : 'h-9 gap-2.5 px-2.5',
          isActive
            ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/12 dark:text-brand-200'
            : 'text-ink-muted hover:bg-surface-hover hover:text-ink',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            size={18}
            aria-hidden="true"
            className={cn(
              'shrink-0 transition-colors',
              isActive ? 'text-brand-600 dark:text-brand-300' : 'text-ink-subtle group-hover:text-ink-muted',
            )}
          />
          {!isRail && <span className="flex-1 truncate">{label}</span>}
          {!isRail && !isAvailable && (
            <span className="rounded px-1.5 py-px text-[10.5px] font-medium text-ink-subtle ring-1 ring-line ring-inset">
              Soon
            </span>
          )}
          {isRail && (
            <span
              role="tooltip"
              className="pointer-events-none absolute left-full z-20 ml-3 rounded-md bg-zinc-900 px-2 py-1 text-xs font-medium whitespace-nowrap text-white opacity-0 shadow-raised transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 dark:bg-zinc-100 dark:text-zinc-900"
            >
              {label}
            </span>
          )}
        </>
      )}
    </NavLink>
  )
}
