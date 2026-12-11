/** Goal progress (0–1) derived from its milestones. */
export function getGoalProgress(goal) {
  const total = goal.milestones.length
  if (total === 0) return 0
  return goal.milestones.filter((milestone) => milestone.isDone).length / total
}

/** The first milestone not yet reached, or null when the goal is complete. */
export function getNextMilestone(goal) {
  return goal.milestones.find((milestone) => !milestone.isDone) ?? null
}
