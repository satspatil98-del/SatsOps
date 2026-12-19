import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Loader2, LogOut } from 'lucide-react'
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

function OnboardingForm({ account, defaults, isReturning, onDone }) {
  const { createPlanner } = useAccount()
  const [values, setValues] = useState(defaults)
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

  const handleSubmit = async (event) => {
    event.preventDefault()
    const result = validateOnboardingInput(values)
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
          ? 'Check your details to set up SatsOps on this device.'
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
            You start with an empty planner at level 1. Your details and planner are saved to your account, so
            they are the same on every device you sign in on.
          </p>
        </div>
      </form>
    </div>
  )
}

/**
 * First sign-in: name, occupation and day hours. Every planner starts empty.
 * Returning accounts normally skip it; `savedProfile` pre-fills it when they can't.
 */
export function OnboardingScreen({ savedProfile = null, onDone }) {
  usePageTitle('Set up your planner')
  const { account, signOut } = useAccount()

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
        onDone={onDone}
      />
    </AccountScreenLayout>
  )
}
