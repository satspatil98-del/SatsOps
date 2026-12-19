import { getMenuItems, NAV_SECTIONS } from '../../config/navigation.js'
import { cn } from '../../lib/cn.js'
import { FeedbackButton } from '../feedback/FeedbackButton.jsx'
import { BrandMark } from './BrandMark.jsx'
import { NavItemLink } from './NavItemLink.jsx'
import { SidebarUserCard } from './SidebarUserCard.jsx'
import { ThemeToggle } from './ThemeToggle.jsx'

/**
 * Navigation content shared by the desktop sidebar, tablet rail and mobile drawer.
 * `isRail` renders the compact icon-only version.
 */
export function Sidebar({ isRail = false, onNavigate, headerAction, className }) {
  const systemItems = getMenuItems('system')
  // A section whose areas are all still to come is left out, heading and all.
  const sections = NAV_SECTIONS.map((section) => ({ ...section, items: getMenuItems(section.key) })).filter(
    (section) => section.items.length > 0,
  )

  return (
    <div className={cn('flex h-full flex-col', className)}>
      <div className={cn('flex h-14 shrink-0 items-center', isRail ? 'justify-center' : 'justify-between px-4')}>
        <BrandMark showWordmark={!isRail} />
        {headerAction}
      </div>

      <nav aria-label="Main" className={cn('flex-1 overflow-y-auto pt-2', isRail ? 'px-3' : 'px-3')}>
        {sections.map((section) => (
          <div key={section.key} className="mb-5">
            {isRail ? (
              <div className="mx-auto mb-2 h-px w-6 bg-line first:hidden" aria-hidden="true" />
            ) : (
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-[0.08em] text-ink-subtle uppercase">
                {section.label}
              </p>
            )}
            <ul className={cn('space-y-0.5', isRail && 'flex flex-col items-center gap-1 space-y-0')}>
              {section.items.map((item) => (
                <li key={item.key}>
                  <NavItemLink item={item} isRail={isRail} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn('shrink-0 space-y-2 border-t border-line p-3', isRail && 'flex flex-col items-center space-y-1')}>
        <FeedbackButton isRail={isRail} />
        <div className={cn('flex items-center', isRail ? 'flex-col gap-1' : 'gap-1')}>
          <ul className={cn(isRail ? 'flex flex-col items-center' : 'flex-1')}>
            {systemItems.map((item) => (
              <li key={item.key}>
                <NavItemLink item={item} isRail={isRail} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
          <ThemeToggle />
        </div>
        <SidebarUserCard isRail={isRail} onNavigate={onNavigate} />
      </div>
    </div>
  )
}
