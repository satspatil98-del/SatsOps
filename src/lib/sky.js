/**
 * The app's background follows the real sky: four periods of the day, each
 * with its own soft palette (defined in index.css under `.sky`).
 */
export const SKY_PERIODS = Object.freeze(['dawn', 'day', 'dusk', 'night'])

/** 'dawn' 5–9 am, 'day' 9 am–4 pm, 'dusk' 4–7 pm, 'night' 7 pm–5 am (local time). */
export function getSkyPeriod(date = new Date()) {
  const hour = date.getHours()
  if (hour >= 5 && hour < 9) return 'dawn'
  if (hour >= 9 && hour < 16) return 'day'
  if (hour >= 16 && hour < 19) return 'dusk'
  return 'night'
}
