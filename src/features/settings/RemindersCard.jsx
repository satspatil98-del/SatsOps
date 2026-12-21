import { Bell, BellOff, BellRing, CircleCheck, Send } from 'lucide-react'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardHeader } from '../../components/ui/Card.jsx'
import { SelectInput } from '../../components/ui/FormControls.jsx'
import { Switch } from '../../components/ui/Switch.jsx'
import { formatLead, REMINDER_LEAD_OPTIONS } from '../../lib/reminders.js'
import { useReminders } from '../../state/useReminders.js'
import { SettingRow } from './SettingRow.jsx'

const LEAD_OPTIONS = REMINDER_LEAD_OPTIONS.map((minutes) => ({ value: String(minutes), label: formatLead(minutes) }))

/** Why this device can't turn reminders on, and what to do instead. */
const UNAVAILABLE = {
  'home-screen':
    'On iPhone and iPad, reminders work in SatsOps on your Home Screen. In Safari, tap Share, then Add to Home Screen, open SatsOps from there and turn them on.',
  blocked:
    'Notifications for SatsOps are blocked here. Allow them in your browser’s site settings (or the phone’s app settings for SatsOps), then come back.',
  unsupported: 'This browser can’t show reminders. Open SatsOps in Chrome, Edge, Firefox or Safari to turn them on.',
}

/**
 * Reminders: a notification before exams, events and meetings (and classes,
 * if chosen). Signed in only, and only once Supabase has the reminder setup
 * (docs/reminders-setup.md). Turning on is per device; when and whether
 * classes count are shared by all the account's devices.
 */
export function RemindersCard() {
  const { status, mode, settings, isBusy, turnOn, turnOff, sendTest, setLeadMinutes, setIncludeClasses } = useReminders()

  if (status !== 'ready') return null

  const offDescription = settings.isOn
    ? 'Your other devices get reminders. Turn them on here too.'
    : `Get a notification ${formatLead(settings.leadMinutes)} your exams, events and meetings.`

  return (
    <Card aria-labelledby="reminders-title">
      <CardHeader icon={Bell} title="Reminders" titleId="reminders-title" />
      <div className="divide-y divide-line border-t border-line">
        {mode === 'on' && (
          <>
            <SettingRow label="This device" description="Gets a notification before your exams, events and meetings.">
              <div className="flex items-center gap-3">
                <span role="status" className="flex items-center gap-1.5 text-[13px] font-medium text-emerald-700 dark:text-emerald-400">
                  <CircleCheck size={16} aria-hidden="true" />
                  On
                </span>
                <Button size="sm" icon={BellOff} onClick={turnOff} disabled={isBusy}>
                  Turn off
                </Button>
              </div>
            </SettingRow>
            <SettingRow label="When" description="For all your devices with reminders on.">
              <SelectInput
                id="reminder-lead"
                aria-label="When to remind you"
                value={String(settings.leadMinutes)}
                onChange={(event) => setLeadMinutes(Number(event.target.value))}
                options={LEAD_OPTIONS}
                className="sm:w-48"
              />
            </SettingRow>
            <SettingRow
              label="Classes too"
              labelId="reminder-classes-label"
              description="A reminder before every class as well."
              descriptionId="reminder-classes-description"
            >
              <Switch
                checked={settings.includeClasses}
                onChange={setIncludeClasses}
                labelledBy="reminder-classes-label"
                describedBy="reminder-classes-description"
              />
            </SettingRow>
            <SettingRow label="Test" description="Check that reminders reach your devices.">
              <Button size="sm" icon={Send} onClick={sendTest} disabled={isBusy}>
                Send a test
              </Button>
            </SettingRow>
          </>
        )}

        {mode === 'off' && (
          <SettingRow label="This device" description={offDescription}>
            <Button size="sm" variant="primary" icon={BellRing} onClick={turnOn} disabled={isBusy}>
              Turn on
            </Button>
          </SettingRow>
        )}

        {UNAVAILABLE[mode] && <SettingRow label="This device" description={UNAVAILABLE[mode]} />}
      </div>
    </Card>
  )
}
