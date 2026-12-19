import { isFeatureAvailable } from '../../../config/navigation.js'
import { useSwipe } from '../../../hooks/useSwipe.js'
import { cn } from '../../../lib/cn.js'
import { DASHBOARD_TABS } from '../dashboardTabs.js'
import { useDashboardTab } from '../useDashboardTab.js'
import { BurnRateCard } from './BurnRateCard.jsx'
import { CartCompassCard } from './CartCompassCard.jsx'
import { HabitsCard } from './HabitsCard.jsx'
import { ThisWeekCard } from './ThisWeekCard.jsx'
import { YourDayCard } from './YourDayCard.jsx'

const PANEL_ID = 'dashboard-panel'
const tabId = (key) => `dashboard-tab-${key}`

function TabPanelContent({ tab }) {
  switch (tab) {
    case 'cart':
      return <CartCompassCard />
    case 'week':
      return <ThisWeekCard />
    case 'burn':
      return <BurnRateCard />
    default:
      return (
        <div className="flex flex-col gap-4">
          <YourDayCard />
          {isFeatureAvailable('habits') && <HabitsCard />}
        </div>
      )
  }
}

/** An open form (a task or shopping item being edited) must never be swiped away. */
const isDialogOpen = () => document.querySelector('dialog[open]') !== null

/**
 * Phones and tablets: the dashboard's cards as mini tabs under the Today card,
 * so the page is short and each card is one tap away. Arrow keys (and Home and
 * End) move between tabs; a sideways swipe on the card does too.
 */
export function DashboardTabs() {
  const { tab, setTab, getCurrent } = useDashboardTab()

  const move = (offset) => {
    const index = DASHBOARD_TABS.findIndex((item) => item.key === getCurrent())
    const next = DASHBOARD_TABS[index + offset]
    if (next) setTab(next.key)
    return next
  }

  const swipe = useSwipe({
    onSwipeLeft: () => !isDialogOpen() && move(1),
    onSwipeRight: () => !isDialogOpen() && move(-1),
  })

  const handleKeyDown = (event) => {
    const current = DASHBOARD_TABS.findIndex((item) => item.key === getCurrent())
    const target = {
      ArrowRight: current + 1,
      ArrowLeft: current - 1,
      Home: 0,
      End: DASHBOARD_TABS.length - 1,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    const next = DASHBOARD_TABS[Math.min(Math.max(target, 0), DASHBOARD_TABS.length - 1)]
    setTab(next.key)
    document.getElementById(tabId(next.key))?.focus()
  }

  return (
    <div className="space-y-3">
      <div
        role="tablist"
        aria-label="Dashboard sections"
        onKeyDown={handleKeyDown}
        className="grid grid-cols-4 gap-1 rounded-xl border border-line bg-surface p-1 shadow-card"
      >
        {DASHBOARD_TABS.map(({ key, label, icon: Icon }) => {
          const isSelected = key === tab
          return (
            <button
              key={key}
              id={tabId(key)}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={PANEL_ID}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setTab(key)}
              className={cn(
                // Phones: icon over label, icons in one line even when a label takes two.
                'flex min-h-14 flex-col items-center justify-start gap-1 rounded-lg px-1 pt-2 pb-1.5 text-center text-[11.5px] leading-[14px] font-medium transition-colors duration-150 sm:min-h-11 sm:flex-row sm:justify-center sm:gap-2 sm:py-1.5 sm:text-[13px]',
                isSelected
                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200'
                  : 'text-ink-muted hover:bg-surface-hover hover:text-ink',
              )}
            >
              <Icon size={18} aria-hidden="true" className="shrink-0" />
              {label}
            </button>
          )
        })}
      </div>
      <div id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(tab)} {...swipe}>
        <TabPanelContent key={tab} tab={tab} />
      </div>
    </div>
  )
}
