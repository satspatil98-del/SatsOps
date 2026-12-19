import { useState } from 'react'
import {
  CircleCheck,
  CircleUserRound,
  Coins,
  Database,
  Download,
  Eraser,
  LogOut,
  MessageSquareText,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Smartphone,
  Sun,
  UserRound,
  UserX,
} from 'lucide-react'
import { useLocation } from 'react-router'
import { FeedbackDialog } from '../../components/feedback/FeedbackDialog.jsx'
import { PageHeader } from '../../components/layout/PageHeader.jsx'
import { Avatar } from '../../components/ui/Avatar.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardHeader } from '../../components/ui/Card.jsx'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx'
import { SelectInput } from '../../components/ui/FormControls.jsx'
import { SegmentedControl } from '../../components/ui/SegmentedControl.jsx'
import { useInstallApp } from '../../hooks/useInstallApp.js'
import { useNow } from '../../hooks/useNow.js'
import { usePageTitle } from '../../hooks/usePageTitle.js'
import { OCCUPATION_LABELS } from '../../lib/account.js'
import { CURRENCIES, getCurrency } from '../../lib/money.js'
import { formatTime } from '../../lib/dates.js'
import { describeSyncStatus } from '../../lib/syncStatus.js'
import { useAccount, useAppActions, useProfile } from '../../state/hooks.js'

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

function SettingRow({ label, description, children }) {
  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{label}</p>
        {description && <p className="mt-0.5 text-[13px] text-ink-muted">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

/** A setting that replaces data: the first click asks, the second does it. */
function ConfirmActionRow({ label, description, warning, buttonLabel, confirmLabel, icon, onConfirm }) {
  const [isConfirming, setIsConfirming] = useState(false)

  const handleConfirm = async () => {
    await onConfirm()
    setIsConfirming(false)
  }

  return (
    <SettingRow label={label} description={isConfirming ? warning : description}>
      {isConfirming ? (
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setIsConfirming(false)}>
            Cancel
          </Button>
          <Button size="sm" variant="danger" icon={icon} onClick={handleConfirm}>
            {confirmLabel}
          </Button>
        </div>
      ) : (
        <Button size="sm" icon={icon} onClick={() => setIsConfirming(true)}>
          {buttonLabel}
        </Button>
      )}
    </SettingRow>
  )
}

/** Who is signed in, Sign out, and Send feedback (only when accounts are on). */
function AccountCard() {
  const { status, account, signOut, deleteAccount } = useAccount()
  const { pathname } = useLocation()
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  if (status !== 'signed-in') return null

  return (
    <Card aria-labelledby="account-title">
      <CardHeader icon={CircleUserRound} title="Account" titleId="account-title" />
      <div className="divide-y divide-line border-t border-line">
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={account.name || account.email} className="size-9 text-[13px]" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">{account.name || 'Google account'}</p>
              <p className="truncate text-[13px] text-ink-muted">{account.email}</p>
            </div>
          </div>
          <Button size="sm" icon={LogOut} onClick={signOut} className="self-start sm:self-auto">
            Sign out
          </Button>
        </div>
        <SettingRow label="Feedback" description="Tell us what works, what doesn’t and what you’d like next.">
          <Button size="sm" icon={MessageSquareText} onClick={() => setIsFeedbackOpen(true)}>
            Send feedback
          </Button>
        </SettingRow>
        <SettingRow label="Delete my account" description="Remove your account, planner and feedback from SatsOps for good.">
          <Button size="sm" icon={UserX} onClick={() => setIsDeleting(true)}>
            Delete account…
          </Button>
        </SettingRow>
      </div>
      <FeedbackDialog isOpen={isFeedbackOpen} onClose={() => setIsFeedbackOpen(false)} page={pathname} />
      <ConfirmDialog
        isOpen={isDeleting}
        onClose={() => setIsDeleting(false)}
        title="Delete your account?"
        message={`This permanently deletes the SatsOps account for ${account.email}: your profile, your planner (classes, exams, tasks, habits, XP and shopping list) and any feedback you sent, on every device. It can’t be undone. Signing in with Google again later starts a new, empty account.`}
        confirmLabel="Delete my account"
        onConfirm={deleteAccount}
      />
    </Card>
  )
}

const INSTALL_HINTS = {
  prompt: 'It opens full screen from its own icon, like any other app, and updates arrive by themselves.',
  ios: 'In Safari, tap Share, then Add to Home Screen. It then opens full screen from its own icon.',
  manual:
    'Open your browser’s menu and choose Install app or Add to Home screen. From WhatsApp or Instagram, open the link in Chrome or Safari first.',
  installed: 'Installed. Open SatsOps from your home screen or app list.',
}

/** Add SatsOps to the home screen. Hidden inside the installed app, where there is nothing to do. */
function InstallCard() {
  const { mode, install } = useInstallApp()

  if (mode === 'app') return null

  return (
    <Card aria-labelledby="install-title">
      <CardHeader icon={Smartphone} title="Install the app" titleId="install-title" />
      <div className="divide-y divide-line border-t border-line">
        <SettingRow label="SatsOps on your home screen" description={INSTALL_HINTS[mode]}>
          {mode === 'prompt' && (
            <Button size="sm" variant="primary" icon={Download} onClick={install}>
              Install app
            </Button>
          )}
          {mode === 'installed' && (
            <span role="status" className="flex items-center gap-1.5 text-[13px] font-medium text-emerald-700 dark:text-emerald-400">
              <CircleCheck size={16} aria-hidden="true" />
              Installed
            </span>
          )}
        </SettingRow>
      </div>
    </Card>
  )
}

/** Whether the planner is in sync with the account, with Sync now (signed in only). */
function SyncRow() {
  const { syncStatus, syncNow } = useAccount()
  const now = useNow(30_000)
  const { label, description, action, isBusy } = describeSyncStatus(syncStatus, now)

  return (
    <SettingRow label="Sync" description={description}>
      <div className="flex items-center gap-3">
        <span role="status" className="text-[13px] font-medium text-ink-muted">
          {label}
        </span>
        {action === 'reload' && (
          <Button size="sm" icon={RotateCw} onClick={() => window.location.reload()}>
            Reload page
          </Button>
        )}
        {action === 'sync' && (
          <Button size="sm" icon={RefreshCw} onClick={syncNow} disabled={isBusy}>
            Sync now
          </Button>
        )}
      </div>
    </SettingRow>
  )
}

export function SettingsPage() {
  usePageTitle('Settings')
  const profile = useProfile()
  const { setTheme, setCurrency, resetSampleData, startFresh } = useAppActions()
  const isSignedIn = useAccount().status === 'signed-in'

  const profileRows = [
    ['Name', profile.name],
    ['Occupation', [OCCUPATION_LABELS[profile.occupationType], profile.occupationLabel].filter(Boolean).join(' · ')],
    ['Day window', `${formatTime(profile.dayStart)} – ${formatTime(profile.dayEnd)}`],
    ['Time zone', profile.timezone],
  ]

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Your account, the app, appearance, currency, profile and your data." />

      <AccountCard />

      <InstallCard />

      <Card aria-labelledby="appearance-title">
        <CardHeader icon={Palette} title="Appearance" titleId="appearance-title" />
        <div className="divide-y divide-line border-t border-line">
          <SettingRow label="Theme" description="System follows your device’s light or dark setting.">
            <SegmentedControl label="Theme" options={THEME_OPTIONS} value={profile.theme} onChange={setTheme} />
          </SettingRow>
        </div>
      </Card>

      <Card aria-labelledby="money-title">
        <CardHeader icon={Coins} title="Money" titleId="money-title" />
        <div className="divide-y divide-line border-t border-line">
          <SettingRow label="Currency" description="Used for prices and totals in Cart Compass.">
            <SelectInput
              id="currency"
              aria-label="Currency"
              value={getCurrency(profile)}
              onChange={(event) => setCurrency(event.target.value)}
              options={CURRENCIES.map(({ code, label }) => ({ value: code, label }))}
              className="sm:w-56"
            />
          </SettingRow>
        </div>
      </Card>

      <Card aria-labelledby="profile-title">
        <CardHeader icon={UserRound} title="Profile" titleId="profile-title" />
        <dl className="divide-y divide-line border-t border-line">
          {profileRows.map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5 px-5 py-3 sm:flex-row sm:justify-between sm:gap-6">
              <dt className="text-[13px] text-ink-muted">{label}</dt>
              <dd className="text-sm font-medium text-ink sm:text-right">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-line px-5 py-3 text-[12.5px] text-ink-subtle">
          {isSignedIn
            ? 'Profile editing arrives in Phase 6.'
            : 'Profile editing and occupation-based setup arrive with user accounts in Phase 6.'}
        </p>
      </Card>

      <Card aria-labelledby="data-title">
        <CardHeader icon={Database} title="Data" titleId="data-title" />
        <div className="divide-y divide-line border-t border-line">
          {isSignedIn ? (
            <SyncRow />
          ) : (
            <SettingRow label="Storage" description="Your data is saved in this browser only.">
              <span className="text-[13px] font-medium text-ink-muted">This device</span>
            </SettingRow>
          )}
          <ConfirmActionRow
            label="Reset sample data"
            description="Restore the original demo tasks, habits, goals and XP."
            warning={
              isSignedIn
                ? 'This replaces all tasks, habits, goals and XP with the original sample data, on every device you sign in on. Your profile and theme are kept.'
                : 'This replaces all tasks, habits, goals and XP with the original sample data. Your theme is kept.'
            }
            buttonLabel="Reset…"
            confirmLabel="Reset data"
            icon={RotateCcw}
            onConfirm={resetSampleData}
          />
          {isSignedIn && (
            <ConfirmActionRow
              label="Clear everything"
              description="Start with an empty planner and add your own classes, exams and tasks."
              warning="This removes every class, exam, task, habit, goal and all XP, on every device you sign in on and in your account. Your profile and theme are kept."
              buttonLabel="Clear…"
              confirmLabel="Clear everything"
              icon={Eraser}
              onConfirm={startFresh}
            />
          )}
        </div>
      </Card>
    </div>
  )
}
