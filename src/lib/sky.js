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

const SUNRISE = 6 * 60
const SUNSET = 18 * 60 + 30
const MINUTES_IN_DAY = 24 * 60

/**
 * Where the sun (6 am–6:30 pm) or the moon (the rest of the night) sits in
 * the dashboard's sky: `x` from the left and `y` from the top, in per cent.
 * Each rises low on the left, peaks halfway and sets low on the right. The
 * path starts at 30% so it rises beside the greeting rather than behind it.
 * @returns {{ body: 'sun' | 'moon', x: number, y: number }}
 */
export function getCelestialPosition(date = new Date()) {
  const minutes = date.getHours() * 60 + date.getMinutes()
  const isDaytime = minutes >= SUNRISE && minutes < SUNSET
  const span = isDaytime ? SUNSET - SUNRISE : MINUTES_IN_DAY - (SUNSET - SUNRISE)
  const elapsed = isDaytime ? minutes - SUNRISE : (minutes - SUNSET + MINUTES_IN_DAY) % MINUTES_IN_DAY
  const progress = elapsed / span
  return {
    body: isDaytime ? 'sun' : 'moon',
    x: Math.round((30 + progress * 64) * 10) / 10,
    y: Math.round((76 - Math.sin(progress * Math.PI) * 60) * 10) / 10,
  }
}
