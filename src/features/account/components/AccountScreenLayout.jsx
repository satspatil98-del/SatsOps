import { BrandMark } from '../../../components/layout/BrandMark.jsx'

/** Page frame for the screens shown before the app opens (sign-in, first-sign-in setup). */
export function AccountScreenLayout({ headerAction, children }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 px-5 sm:px-8">
        <BrandMark />
        {headerAction}
      </header>
      <main id="main-content" className="flex flex-1 flex-col">
        {children}
      </main>
    </div>
  )
}
