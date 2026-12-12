import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Loader2, LogOut } from 'lucide-react'
import { SplashScreen } from '../../components/layout/SplashScreen.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Field, TextInput } from '../../components/ui/FormControls.jsx'
import { usePageTitle } from '../../hooks/usePageTitle.js'
import {
  getFirstName,
  getOnboardingDefaults,
  LABEL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  OCCUPATION_OPTIONS,
  validateOnboardingInput,
} from '../../lib/account.js'
import { cn } from '../../lib/cn.js'
import { useAccount } from '../../state/hooks.js'
import { AccountScreenLayout } from './components/AccountScreenLayout.jsx'

const START_CHOICES = [
  {
    value: 'fresh',
    title: 'Start fresh',
    text: 'An empty planner. Add your own classes, exams and tasks.',
  },
  {
    value: 'sample',
    title: 'Explore with sample data',
    text: 'A sample MBA week with classes, tasks and XP, so you can try every feature. Clear it any time in Settings.',
  },
  {
    value: 'device',
    title: 'Keep what’s on this device',
    text: 'Use the planner already saved in this browser.',
  },
]

const CHOICE_CLASSES =
  'cursor-pointer rounded-lg border border-line bg-surface shadow-card transition-[border-color,background-color,box-shadow] duration-150 hover:border-line-strong has-checked:border-brand-500 has-checked:bg-brand-50/60 has-focus-visible:ring-3 has-focus-visible:ring-brand-500/25 dark:has-checked:bg-brand-500/10'

const HEADING_CLASSES = 'text-[15px] font-semibold text-ink'

function SectionHeading({ id, title, description }) {
  return (
    <div className="mb-4">
      <h2 id={id} className={HEADING_CLASSES}>
        {title}
      </h2>
      {description && <p className="mt-0.5 text-[13px] text-ink-muted">{description}</p>}
    </div>
  )
}

function OnboardingForm({ account, defaults, isReturning, canKeepDeviceData, onDone }) {
  const { createPlanner } = useAccount()
  const [values, setValues] = useState({ ...defaults, start: canKeepDeviceData ? 'device' : '' })
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const formRef = useRef(null)

  // After a failed submit, move focus to the first field that needs attention.
  useEffect(() => {
    if (attempt > 0) formRef.current?.querySelector('[aria-invalid="true"]')?.focus()
  }, [attempt])

  const set = (field) => (event) => setValues((current) => ({ ...current, [field]: event.target.value }))
  const occupation = OCCUPATION_OPTIONS.find((option) => option.value === values.occupationType)
  const startChoices = START_CHOICES.filter((choice) => choice.value !== 'device' || canKeepDeviceData)

  const handleSubmit = async (event) => {
    event.preventDefault()
    const result = validateOnboardingInput(values, { canKeepDeviceData })
    setErrors(result.errors)
    if (!result.isValid) {
      setAttempt((count) => count + 1)
      return
    }
    setIsSaving(true)
    setSubmitError(null)
    try {
      await createPlanner(result.values)
      onDone()
    } catch (error) {
      setSubmitError(error.message)
      setIsSaving(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl px-5 pt-4 pb-16 sm:px-8 motion-safe:animate-fade-in-up">
      <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[1.75rem]">
        Welcome{isReturning ? ' back' : ''}, {getFirstName({ ...account, name: values.name || account.name })}
      </h1>
      <p className="mt-1.5 text-[15px] text-ink-muted">
        {isReturning
          ? 'Check your details, then choose how to start on this device.'
          : 'A few details to set up your planner. It takes under a minute.'}
      </p>

      <form ref={formRef} noValidate onSubmit={handleSubmit} className="mt-8 space-y-9">
        <section aria-labelledby="about-title">
          <SectionHeading id="about-title" title="About you" />
          <div className="space-y-4">
            <Field label="Your name" htmlFor="onboarding-name" error={errors.name}>
              <TextInput
                id="onboarding-name"
                value={values.name}
                onChange={set('name')}
                error={errors.name}
                autoComplete="name"
                maxLength={NAME_MAX_LENGTH + 20}
              />
            </Field>

            <fieldset>
              <legend className="mb-1.5 text-[13px] font-medium text-ink">What do you do?</legend>
              <div className="grid grid-cols-2 gap-2">
                {OCCUPATION_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={cn(
                      CHOICE_CLASSES,
                      'flex min-h-10 items-center justify-center px-3 py-2 text-center text-[13px] font-medium text-ink-muted has-checked:text-brand-700 dark:has-checked:text-brand-200',
                    )}
                  >
                    <input
                      type="radio"
                      name="occupationType"
                      value={option.value}
                      checked={values.occupationType === option.value}
                      onChange={set('occupationType')}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <Field
              label="Course or role"
              htmlFor="onboarding-label"
              optional
              error={errors.occupationLabel}
              hint="Shown on your profile."
            >
              <TextInput
                id="onboarding-label"
                value={values.occupationLabel}
                onChange={set('occupationLabel')}
                error={errors.occupationLabel}
                hint="Shown on your profile."
                placeholder={occupation?.placeholder}
                maxLength={LABEL_MAX_LENGTH + 20}
              />
            </Field>
          </div>
        </section>

        <section aria-labelledby="day-title">
          <SectionHeading id="day-title" title="Your day" description="Your schedule and free time use these hours." />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Starts at" htmlFor="onboarding-day-start" error={errors.dayStart}>
              <TextInput
                id="onboarding-day-start"
                type="time"
                step={300}
                value={values.dayStart}
                onChange={set('dayStart')}
                error={errors.dayStart}
              />
            </Field>
            <Field label="Ends at" htmlFor="onboarding-day-end" error={errors.dayEnd}>
              <TextInput
                id="onboarding-day-end"
                type="time"
                step={300}
                value={values.dayEnd}
                onChange={set('dayEnd')}
                error={errors.dayEnd}
              />
            </Field>
          </div>
        </section>

        <section>
          <fieldset aria-describedby={errors.start ? 'onboarding-start-error' : undefined}>
            <legend className={cn(HEADING_CLASSES, 'mb-4')}>How would you like to start?</legend>
            <div className="space-y-2.5">
              {startChoices.map((choice) => (
                <label key={choice.value} className={cn(CHOICE_CLASSES, 'group flex gap-3 p-3.5')}>
                  <input
                    type="radio"
                    name="start"
                    value={choice.value}
                    checked={values.start === choice.value}
                    onChange={set('start')}
                    aria-invalid={errors.start ? true : undefined}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border border-line-strong bg-surface text-white transition-colors peer-checked:border-brand-600 peer-checked:bg-brand-600"
                  >
                    {values.start === choice.value && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{choice.title}</span>
                    <span className="mt-0.5 block text-[13px] text-ink-muted">{choice.text}</span>
                  </span>
                </label>
              ))}
            </div>
            {errors.start && (
              <p id="onboarding-start-error" className="mt-2 text-[12.5px] text-rose-600 dark:text-rose-400">
                {errors.start}
              </p>
            )}
          </fieldset>
        </section>

        <div>
          {submitError && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
            >
              {submitError}
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            disabled={isSaving}
            className="h-11 w-full text-[15px] sm:w-auto sm:px-6"
            icon={isSaving ? undefined : ArrowRight}
          >
            {isSaving && <Loader2 size={16} aria-hidden="true" className="animate-spin" />}
            {isSaving ? 'Setting up…' : 'Create my planner'}
          </Button>
          <p className="mt-3 text-[12.5px] leading-relaxed text-ink-subtle">
            Your name and what you do are saved to your account, so the person who shared SatsOps knows who is
            testing. Your planner itself stays on this device.
          </p>
        </div>
      </form>
    </div>
  )
}

/** First sign-in on this device: name, occupation, day hours and how to start. */
export function OnboardingScreen({ canKeepDeviceData, onDone }) {
  usePageTitle('Set up your planner')
  const { account, signOut, loadSavedProfile } = useAccount()
  const [savedProfile, setSavedProfile] = useState(undefined)

  useEffect(() => {
    let isActive = true
    loadSavedProfile().then((profile) => isActive && setSavedProfile(profile))
    return () => {
      isActive = false
    }
  }, [loadSavedProfile])

  if (savedProfile === undefined) return <SplashScreen />

  return (
    <AccountScreenLayout
      headerAction={
        <div className="flex min-w-0 items-center gap-2">
          <span className="hidden max-w-60 truncate text-[13px] text-ink-muted sm:block">{account.email}</span>
          <Button size="sm" variant="ghost" icon={LogOut} onClick={signOut}>
            Sign out
          </Button>
        </div>
      }
    >
      <OnboardingForm
        account={account}
        defaults={getOnboardingDefaults(account, savedProfile)}
        isReturning={Boolean(savedProfile)}
        canKeepDeviceData={canKeepDeviceData}
        onDone={onDone}
      />
    </AccountScreenLayout>
  )
}
