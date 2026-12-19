import { isFeatureAvailable } from '../../config/navigation.js'
import { usePageTitle } from '../../hooks/usePageTitle.js'
import { CartCompassCard } from './components/CartCompassCard.jsx'
import { ComingUpCard } from './components/ComingUpCard.jsx'
import { HabitsCard } from './components/HabitsCard.jsx'
import { ThisWeekCard } from './components/ThisWeekCard.jsx'
import { TodayHero } from './components/TodayHero.jsx'
import { YourDayCard } from './components/YourDayCard.jsx'

/**
 * Most important first: today at a glance (progress and level), then two
 * columns on desktops. The left is today: your day (what's next, ticked off in
 * place), habits (once the Habit Tracker is built) and the week's progress
 * below them. The right is what's ahead: coming up and Cart Compass (the
 * shopping list). On phones and tablets the week's progress closes the page.
 */
export function DashboardPage() {
  usePageTitle('Dashboard')

  return (
    <div className="space-y-4 lg:space-y-5">
      <TodayHero />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12 lg:gap-5">
        {/* Today: your day, then habits. */}
        <div className="flex flex-col gap-4 md:col-span-2 lg:col-span-7 lg:gap-5">
          <YourDayCard className="lg:flex-1" />
          {isFeatureAvailable('habits') && <HabitsCard />}
        </div>
        {/* Ahead: dates and shopping, side by side on tablets, stacked beside "today" and the week on desktops. */}
        <div className="grid grid-cols-1 gap-4 md:col-span-2 md:grid-cols-2 lg:col-span-5 lg:row-span-2 lg:flex lg:flex-col lg:gap-5">
          <ComingUpCard />
          <CartCompassCard className="lg:flex-1" />
        </div>
        <ThisWeekCard className="md:col-span-2 lg:col-span-7" />
      </div>
    </div>
  )
}
