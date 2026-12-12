import { CalendarDays, FileUp, Loader2, Sparkles } from 'lucide-react'
import { usePageTitle } from '../../hooks/usePageTitle.js'
import { getFirstName } from '../../lib/account.js'
import { cn } from '../../lib/cn.js'
import { useAccount } from '../../state/hooks.js'
import { AccountScreenLayout } from './components/AccountScreenLayout.jsx'
import { GoogleLogo } from './components/GoogleLogo.jsx'
import { PlannerPreview } from './components/PlannerPreview.jsx'

const FEATURES = [
  { icon: CalendarDays, title: 'Your week at a glance', text: 'Day, week and month views, with your free time shown.' },
  { icon: FileUp, title: 'Bring in your timetable', text: 'From a photo, PDF, Excel or Word file. You check it first.' },
  { icon: Sparkles, title: 'Earn XP as you go', text: 'Finish tasks and keep streaks to level up.' },
]

const GOOGLE_BUTTON_CLASSES =
  'mt-6 inline-flex w-full items-center gap-3 rounded-xl border border-line-strong bg-surface text-[15px] font-medium text-ink shadow-card transition-[background-color,box-shadow,transform] duration-150 ease-out hover:bg-surface-hover hover:shadow-raised focus-visible:ring-3 focus-visible:ring-brand-500/30 focus-visible:outline-none active:scale-[0.99] disabled:pointer-events-none disabled:opacity-70'

function GoogleIcon({ isBusy }) {
  return isBusy ? (
    <Loader2 size={18} aria-hidden="true" className="shrink-0 animate-spin text-ink-subtle" />
  ) : (
    <GoogleLogo className="size-[18px] shrink-0" />
  )
}

/**
 * First screen for signed-out visitors: what SatsOps is, and Continue with Google.
 * Someone who signed in here before sees "Continue as <name>", which takes them
 * through Google without the account list.
 */
export function SignInScreen() {
  usePageTitle('Sign in')
  const { signIn, isRedirecting, error, lastAccount } = useAccount()

  return (
    <AccountScreenLayout>
      <div className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-12 px-5 pt-6 pb-12 sm:px-8 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-center lg:gap-16 lg:pt-6 lg:pb-20">
        <section aria-labelledby="sign-in-title" className="max-w-md motion-safe:animate-fade-in-up">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[12px] font-medium text-ink-muted shadow-card">
            <span className="size-1.5 rounded-full bg-brand-500" aria-hidden="true" />
            Early preview
          </p>
          <h1 id="sign-in-title" className="mt-5 text-[2rem] leading-[1.15] font-semibold tracking-tight text-ink sm:text-[2.5rem]">
            Plan your week.
            <br />
            <span className="text-brand-600 dark:text-brand-400">Level up your days.</span>
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-muted">
            Classes, exams, tasks and habits in one calm planner. Add things by typing them in, from a photo or from a
            file.
          </p>

          {error && (
            <p
              role="alert"
              className="mt-6 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
            >
              {error}
            </p>
          )}

          {lastAccount ? (
            <div className="sm:max-w-sm">
              <button
                type="button"
                onClick={() => signIn({ loginHint: lastAccount.email })}
                disabled={isRedirecting}
                className={cn(GOOGLE_BUTTON_CLASSES, 'h-14 px-4 text-left')}
              >
                <GoogleIcon isBusy={isRedirecting} />
                <span className="min-w-0">
                  <span className="block truncate">
                    {isRedirecting ? 'Opening Google…' : `Continue as ${getFirstName(lastAccount)}`}
                  </span>
                  <span className="block truncate text-[12.5px] font-normal text-ink-muted">{lastAccount.email}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => signIn({ chooseAccount: true })}
                disabled={isRedirecting}
                className="mt-1.5 -ml-1 inline-flex h-10 items-center rounded-md px-1 text-[13px] font-medium text-ink-muted underline decoration-line-strong underline-offset-2 transition-colors duration-150 hover:text-ink hover:decoration-current focus-visible:ring-3 focus-visible:ring-brand-500/30 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-60"
              >
                Use another Google account
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => signIn()}
              disabled={isRedirecting}
              className={cn(GOOGLE_BUTTON_CLASSES, 'h-12 justify-center px-5 sm:w-auto sm:min-w-72')}
            >
              <GoogleIcon isBusy={isRedirecting} />
              {isRedirecting ? 'Opening Google…' : 'Continue with Google'}
            </button>
          )}
          <p className="mt-3 max-w-sm text-[12.5px] leading-relaxed text-ink-subtle">
            We use your Google name, email and photo to create your account. Your planner is saved on this device.{' '}
            <a
              href={`${import.meta.env.BASE_URL}privacy.html`}
              className="rounded-sm font-medium text-ink-muted underline decoration-line-strong underline-offset-2 transition-colors duration-150 hover:text-ink hover:decoration-current focus-visible:ring-3 focus-visible:ring-brand-500/30 focus-visible:outline-none"
            >
              Privacy policy
            </a>
          </p>

          <ul className="mt-10 space-y-4 border-t border-line pt-8">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/12 dark:text-brand-300">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-medium text-ink">{title}</p>
                  <p className="text-[13px] text-ink-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <div className="relative hidden lg:block">
          <div
            aria-hidden="true"
            className="absolute -inset-8 rounded-[2rem] bg-linear-to-br from-brand-100/80 via-brand-50/40 to-transparent dark:from-brand-500/15 dark:via-brand-500/5"
          />
          <PlannerPreview className="relative motion-safe:animate-fade-in-up" />
        </div>
      </div>
    </AccountScreenLayout>
  )
}
