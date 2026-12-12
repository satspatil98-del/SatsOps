import { cn } from '../../../lib/cn.js'
import { getCelestialPosition, getSkyPeriod } from '../../../lib/sky.js'

/** Clouds drift across by day (positions when motion is reduced, then speed and head start). */
const CLOUDS = [
  { x: '48%', y: '8%', width: 150, speed: '150s', delay: '-40s', opacity: 0.95 },
  { x: '64%', y: '34%', width: 96, speed: '120s', delay: '-95s', opacity: 0.75 },
  { x: '84%', y: '4%', width: 120, speed: '180s', delay: '-150s', opacity: 0.6 },
]

/** A handful of brighter stars that twinkle at night (the rest are a faint tiled field). */
const STARS = [
  { x: '14%', y: '16%', delay: '0s' },
  { x: '31%', y: '38%', delay: '1.2s' },
  { x: '58%', y: '12%', delay: '2.1s' },
  { x: '77%', y: '30%', delay: '0.6s' },
  { x: '90%', y: '9%', delay: '1.7s' },
]

function Cloud({ x, y, width, speed, delay, opacity }) {
  return (
    <svg
      viewBox="0 0 120 48"
      className="scene-cloud"
      style={{ '--cloud-x': x, '--cloud-speed': speed, '--cloud-delay': delay, top: y, width, opacity }}
    >
      <path d="M22 46h76a18 18 0 0 0 2-35.9A24 24 0 0 0 55.4 6 20 20 0 0 0 24 22.5 12 12 0 0 0 22 46Z" />
    </svg>
  )
}

/**
 * A small, real-feeling sky for the dashboard's Today card: the colours of
 * the hour, the sun or moon where it actually is, clouds by day, stars by
 * night and hills that melt into the card below. Purely decorative.
 */
export function SkyScene({ now, className }) {
  const period = getSkyPeriod(now)
  const { body, x, y } = getCelestialPosition(now)

  return (
    <div aria-hidden="true" data-period={period} className={cn('scene pointer-events-none absolute inset-0 overflow-hidden', className)}>
      {body === 'moon' && (
        <div className="scene-stars">
          {STARS.map((star) => (
            <span key={star.x} className="scene-star" style={{ left: star.x, top: star.y, animationDelay: star.delay }} />
          ))}
        </div>
      )}
      <span className={`scene-${body}`} style={{ left: `${x}%`, top: `${y}%` }} />
      {body === 'sun' && CLOUDS.map((cloud) => <Cloud key={cloud.x} {...cloud} />)}
      <svg viewBox="0 0 1440 160" preserveAspectRatio="xMidYMax slice" className="scene-hills">
        <path className="scene-hill-far" d="M0 78C120 52 230 40 360 58s250 46 380 22 230-62 380-50 210 52 320 40V160H0Z" />
        <path className="scene-hill-mid" d="M0 112c140-30 270-38 410-16s240 30 380 6 260-40 400-26 200 34 250 30V160H0Z" />
        <path className="scene-hill-near" d="M0 146c200-20 400-24 600-12s420 14 600 2 200-6 240-4V160H0Z" />
      </svg>
    </div>
  )
}
