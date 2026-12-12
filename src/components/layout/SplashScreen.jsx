import { BrandMark } from './BrandMark.jsx'

/** Full-screen brand mark shown while the app or the sign-in state loads. */
export function SplashScreen({ label = 'Loading SatsOps' }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <div role="status" aria-label={label} className="motion-safe:animate-pulse">
        <BrandMark />
      </div>
    </div>
  )
}
