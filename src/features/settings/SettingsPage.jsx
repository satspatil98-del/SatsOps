import { useState } from 'react'
import { Database, Monitor, Moon, Palette, RotateCcw, Sun, UserRound } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardHeader } from '../../components/ui/Card.jsx'
import { SegmentedControl } from '../../components/ui/SegmentedControl.jsx'
import { usePageTitle } from '../../hooks/usePageTitle.js'
import { formatTime } from '../../lib/dates.js'
import { useAppActions, useProfile } from '../../state/hooks.js'

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

const OCCUPATION_LABELS = {
  student: 'Student',
  professional: 'Working professional',
  freelancer: 'Freelancer',
  other: 'Other',
}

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

function ResetDataRow() {
  const { resetSampleData } = useAppActions()
  const [isConfirming, setIsConfirming] = useState(false)

  const handleConfirm = async () => {
    await resetSampleData()
    setIsConfirming(false)
  }

  return (
    <SettingRow
      label="Reset sample data"
      description={
        isConfirming
          ? 'This replaces all tasks, habits, goals and XP with the original sample data. Your theme is kept.'
          : 'Restore the original demo tasks, habits, goals and XP.'
      }
    >
      {isConfirming ? (
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setIsConfirming(false)}>
            Cancel
          </Button>
          <Button size="sm" variant="danger" icon={RotateCcw} onClick={handleConfirm}>
            Reset data
          </Button>
        </div>
      ) : (
        <Button size="sm" icon={RotateCcw} onClick={() => setIsConfirming(true)}>
          Reset…
        </Button>
      )}
    </SettingRow>
  )
}

export function SettingsPage() {
  usePageTitle('Settings')
  const profile = useProfile()
  const { setTheme } = useAppActions()

  const profileRows = [
    ['Name', profile.name],
    ['Occupation', `${OCCUPATION_LABELS[profile.occupationType]} · ${profile.occupationLabel}`],
    ['Day window', `${formatTime(profile.dayStart)} – ${formatTime(profile.dayEnd)}`],
    ['Time zone', profile.timezone],
  ]

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Appearance, profile and data for this device." />

      <Card aria-labelledby="appearance-title">
        <CardHeader icon={Palette} title="Appearance" titleId="appearance-title" />
        <div className="divide-y divide-line border-t border-line">
          <SettingRow label="Theme" description="System follows your device’s light or dark setting.">
            <SegmentedControl label="Theme" options={THEME_OPTIONS} value={profile.theme} onChange={setTheme} />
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
          Profile editing and occupation-based setup arrive with user accounts in Phase 6.
        </p>
      </Card>

      <Card aria-labelledby="data-title">
        <CardHeader icon={Database} title="Data" titleId="data-title" />
        <div className="divide-y divide-line border-t border-line">
          <SettingRow label="Storage" description="Your data is saved in this browser only. Cloud sync arrives in Phase 6.">
            <span className="text-[13px] font-medium text-ink-muted">This device</span>
          </SettingRow>
          <ResetDataRow />
        </div>
      </Card>
    </div>
  )
}
