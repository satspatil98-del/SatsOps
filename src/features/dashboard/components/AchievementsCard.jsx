import { Trophy } from 'lucide-react'
import { AchievementTile } from '../../../components/gamification/AchievementTile.jsx'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { CardLink } from '../../../components/ui/CardLink.jsx'
import { cn } from '../../../lib/cn.js'
import { ACHIEVEMENTS } from '../../../lib/achievements.js'
import { formatRelativeDay, toDateKey } from '../../../lib/dates.js'
import { useUserAchievements } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

export function AchievementsCard({ className }) {
  const userAchievements = useUserAchievements()
  const { today } = useDashboardData()
  const unlockedAt = new Map(userAchievements.map((record) => [record.achievementKey, record.unlockedAt]))

  // Unlocked first (most recent first), then locked ones.
  const ordered = [...ACHIEVEMENTS].sort((a, b) => {
    const aTime = unlockedAt.get(a.key) ?? ''
    const bTime = unlockedAt.get(b.key) ?? ''
    return bTime.localeCompare(aTime)
  })

  return (
    <Card className={cn('flex flex-col', className)} aria-labelledby="achievements-title">
      <CardHeader
        icon={Trophy}
        title="Achievements"
        titleId="achievements-title"
        meta={`${unlockedAt.size} of ${ACHIEVEMENTS.length}`}
        action={<CardLink to="/achievements">View all</CardLink>}
      />
      <ul className="grid grid-cols-1 gap-1 px-3 pb-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
        {ordered.map((achievement) => {
          const unlocked = unlockedAt.get(achievement.key)
          return (
            <li key={achievement.key}>
              <AchievementTile
                achievement={achievement}
                unlockedLabel={unlocked ? `Unlocked ${formatRelativeDay(toDateKey(new Date(unlocked)), today).toLowerCase()}` : null}
              />
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
