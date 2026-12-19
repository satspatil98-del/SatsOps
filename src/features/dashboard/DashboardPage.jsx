import { isFeatureAvailable } from '../../config/navigation.js'
import { useMediaQuery } from '../../hooks/useMediaQuery.js'
import { usePageTitle } from '../../hooks/usePageTitle.js'
import { BurnRateCard } from './components/BurnRateCard.jsx'
import { CartCompassCard } from './components/CartCompassCard.jsx'
import { DashboardTabs } from './components/DashboardTabs.jsx'
import { HabitsCard } from './components/HabitsCard.jsx'
import { ThisWeekCard } from './components/ThisWeekCard.jsx'
import { TodayHero } from './components/TodayHero.jsx'
import { YourDayCard } from './components/YourDayCard.jsx'
import { DESKTOP_QUERY } from './dashboardTabs.js'

/**
 * Desktops show every card: today on the left (your day, then habits once the
 * Habit Tracker is built) beside Cart Compass (the shopping list), and the
 * week's progress underneath at full width.
 */
function DashboardGrid() {
  return (
    <div className="grid grid-cols-12 gap-5">
      <div className="col-span-7 flex flex-col gap-5">
        <YourDayCard className="flex-1" />
        {isFeatureAvailable('habits') && <HabitsCard />}
      </div>
      <CartCompassCard className="col-span-5" />
      <ThisWeekCard className="col-span-12" />
      <BurnRateCard className="col-span-12" />
    </div>
  )
}

/**
 * Most important first: today at a glance (progress and level). Below it,
 * desktops show every card; phones and tablets show one card at a time under
 * mini tabs, so the page doesn't need a long scroll.
 */
export function DashboardPage() {
  usePageTitle('Dashboard')
  const isDesktop = useMediaQuery(DESKTOP_QUERY)

  return (
    <div className="space-y-4 lg:space-y-5">
      <TodayHero />
      {isDesktop ? <DashboardGrid /> : <DashboardTabs />}
    </div>
  )
}
