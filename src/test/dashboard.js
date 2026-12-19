import { fireEvent, screen } from '@testing-library/react'

/**
 * Open every fold of the dashboard's "Your day" card ("Earlier today" and
 * "Show N more items today"), so all of today's items are on screen whatever
 * the time of day.
 */
export function showWholeDay() {
  const more = screen.queryByRole('button', { name: /^Show \d+ more items? today$/ })
  if (more) fireEvent.click(more)
  const earlier = screen.queryByRole('button', { name: /^Earlier today/ })
  if (earlier?.getAttribute('aria-expanded') === 'false') fireEvent.click(earlier)
}

/**
 * Tests get the phone layout, where the dashboard shows one card at a time
 * under tabs. Open the tab with this name (Your day, Cart Compass or This
 * week) and wait until it shows.
 */
export async function openDashboardTab(name) {
  fireEvent.click(screen.getByRole('tab', { name }))
  await screen.findByRole('tab', { name, selected: true })
}
