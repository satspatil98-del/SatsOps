import { usePageTitle } from '../../hooks/usePageTitle.js'
import { AchievementsCard } from './components/AchievementsCard.jsx'
import { DashboardHeader } from './components/DashboardHeader.jsx'
import { GoalsCard } from './components/GoalsCard.jsx'
import { HabitsCard } from './components/HabitsCard.jsx'
import { LevelCard } from './components/LevelCard.jsx'
import { TodayStats } from './components/TodayStats.jsx'
import { TodayTasksCard } from './components/TodayTasksCard.jsx'
import { TodayTimelineCard } from './components/TodayTimelineCard.jsx'
import { WeeklyXpCard } from './components/WeeklyXpCard.jsx'

export function DashboardPage() {
  usePageTitle('Dashboard')

  return (
    <div className="space-y-6 lg:space-y-8">
      <DashboardHeader />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12 lg:gap-5">
        <LevelCard className="md:col-span-2 lg:col-span-5" />
        <TodayStats className="md:col-span-2 lg:col-span-7" />
        <TodayTasksCard className="md:col-span-2 lg:col-span-7" />
        <TodayTimelineCard className="md:col-span-2 lg:col-span-5" />
        <HabitsCard className="md:col-span-2 lg:col-span-7" />
        <WeeklyXpCard className="md:col-span-1 lg:col-span-5" />
        <GoalsCard className="md:order-last md:col-span-2 lg:order-none lg:col-span-7" />
        <AchievementsCard className="md:col-span-1 lg:col-span-5" />
      </div>
    </div>
  )
}
