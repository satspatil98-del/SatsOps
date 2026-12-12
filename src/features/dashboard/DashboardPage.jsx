import { usePageTitle } from '../../hooks/usePageTitle.js'
import { ComingUpCard } from './components/ComingUpCard.jsx'
import { HabitsCard } from './components/HabitsCard.jsx'
import { ThisWeekCard } from './components/ThisWeekCard.jsx'
import { TodayHero } from './components/TodayHero.jsx'
import { YourDayCard } from './components/YourDayCard.jsx'

/**
 * Four blocks, most important first: today at a glance (progress and level),
 * your day (what's next, ticked off in place), habits and what's coming up,
 * then the week's progress.
 */
export function DashboardPage() {
  usePageTitle('Dashboard')

  return (
    <div className="space-y-4 lg:space-y-5">
      <TodayHero />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12 lg:gap-5">
        <YourDayCard className="md:col-span-2 lg:col-span-7" />
        {/* Side by side on tablets; stacked beside "Your day" on desktops, with "Coming up" taking the spare height. */}
        <div className="grid grid-cols-1 gap-4 md:col-span-2 md:grid-cols-2 lg:col-span-5 lg:flex lg:flex-col lg:gap-5">
          <HabitsCard />
          <ComingUpCard className="lg:flex-1" />
        </div>
        <ThisWeekCard className="md:col-span-2 lg:col-span-12" />
      </div>
    </div>
  )
}
