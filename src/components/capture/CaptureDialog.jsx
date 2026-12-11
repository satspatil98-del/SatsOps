import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ImageUp, Lock, ScanSearch, ScanText, Sparkles } from 'lucide-react'
import { extractItems } from '../../lib/capture.js'
import { cn } from '../../lib/cn.js'
import { cancelRecognition, recognizeImage } from '../../services/ocrService.js'
import { useAppActions, useProfile, useToday } from '../../state/hooks.js'
import { Button } from '../ui/Button.jsx'
import { Dialog, DialogBody, DialogFooter } from '../ui/Dialog.jsx'
import { EmptyState } from '../ui/EmptyState.jsx'
import { ProgressBar } from '../ui/ProgressBar.jsx'
import { blankDraft, hasErrors, toDrafts, validateDraft } from './captureDrafts.js'
import { ReviewItem } from './ReviewItem.jsx'

const SAMPLE_IMAGE_URL = `${import.meta.env.BASE_URL}samples/exam-email.png`
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp']

/** Smart Capture: photo or screenshot → reviewed tasks, exams and events. */
export function CaptureDialog({ isOpen, onClose }) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title="Add from photo"
      description="Upload a screenshot or photo of an email, notice or timetable. Review what we find before anything is saved."
    >
      <CaptureFlow onClose={onClose} />
    </Dialog>
  )
}

function CaptureFlow({ onClose }) {
  const today = useToday()
  const profile = useProfile()
  const { importCapturedItems } = useAppActions()

  const [step, setStep] = useState('pick') // 'pick' | 'reading' | 'review'
  const [previewUrl, setPreviewUrl] = useState(null)
  const [progress, setProgress] = useState({ stage: 'loading', progress: 0 })
  const [ocrText, setOcrText] = useState('')
  const [drafts, setDrafts] = useState([])
  const [errors, setErrors] = useState({})
  const [pickError, setPickError] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const runId = useRef(0)
  const isReading = useRef(false)

  // Free the preview image, and stop OCR if the dialog closes mid-read.
  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl])
  useEffect(
    () => () => {
      runId.current += 1
      if (isReading.current) cancelRecognition()
    },
    [],
  )

  const processFile = useCallback(
    async (file) => {
      if (!file || !ACCEPTED_TYPES.includes(file.type)) {
        setPickError('Choose an image file (PNG, JPG or WebP). For PDFs, take a screenshot first.')
        return
      }
      if (file.size > 15 * 1024 * 1024) {
        setPickError('That image is over 15 MB. Try a screenshot or a smaller photo.')
        return
      }
      const currentRun = ++runId.current
      setPickError('')
      setPreviewUrl(URL.createObjectURL(file))
      setProgress({ stage: 'loading', progress: 0 })
      setStep('reading')
      isReading.current = true
      try {
        const { text } = await recognizeImage(file, {
          onProgress: (update) => currentRun === runId.current && setProgress(update),
        })
        if (currentRun !== runId.current) return
        const items = extractItems(text, { today, occupationType: profile.occupationType })
        setOcrText(text.trim())
        setDrafts(toDrafts(items, today))
        setErrors({})
        setStep('review')
      } catch (error) {
        if (currentRun !== runId.current) return
        setPickError(`We couldn’t read that image (${error.message}). Please try another.`)
        setStep('pick')
      } finally {
        if (currentRun === runId.current) isReading.current = false
      }
    },
    [today, profile.occupationType],
  )

  // Paste a screenshot straight from the clipboard.
  useEffect(() => {
    if (step !== 'pick') return undefined
    const handlePaste = (event) => {
      const file = [...(event.clipboardData?.files ?? [])].find((item) => item.type.startsWith('image/'))
      if (file) {
        event.preventDefault()
        processFile(file)
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [step, processFile])

  const handleTrySample = async () => {
    try {
      const response = await fetch(SAMPLE_IMAGE_URL)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const blob = await response.blob()
      processFile(new File([blob], 'exam-email.png', { type: 'image/png' }))
    } catch (error) {
      setPickError(`The sample image couldn’t be loaded (${error.message}).`)
    }
  }

  const handleCancelReading = async () => {
    runId.current += 1
    isReading.current = false
    await cancelRecognition()
    setStep('pick')
  }

  const startOver = () => {
    setDrafts([])
    setOcrText('')
    setPreviewUrl(null)
    setStep('pick')
  }

  const updateDraft = (index) => (next) => {
    setDrafts((current) => current.map((draft, position) => (position === index ? next : draft)))
    if (errors[index]) setErrors((current) => ({ ...current, [index]: validateDraft(next) }))
  }

  const included = drafts.filter((draft) => draft.isIncluded)

  const handleSave = async () => {
    const nextErrors = Object.fromEntries(drafts.map((draft, index) => [index, draft.isIncluded ? validateDraft(draft) : {}]))
    setErrors(nextErrors)
    if (Object.values(nextErrors).some(hasErrors)) return
    setIsSaving(true)
    const created = await importCapturedItems(
      included.map((draft) => ({ ...draft, title: draft.title.trim(), location: draft.location.trim() })),
      today,
    )
    setIsSaving(false)
    if (created) onClose()
  }

  // ------------------------------------------------------------------ pick
  if (step === 'pick') {
    return (
      <>
        <DialogBody className="space-y-4">
          <label
            onDragOver={(event) => {
              event.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault()
              setIsDragging(false)
              processFile(event.dataTransfer.files?.[0])
            }}
            className={cn(
              'flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors duration-150 focus-within:border-brand-500',
              isDragging ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-500/10' : 'border-line-strong hover:border-brand-400 hover:bg-surface-hover',
            )}
          >
            <span className="mb-3 grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
              <ImageUp size={22} aria-hidden="true" />
            </span>
            <span className="text-sm font-medium text-ink">Choose an image or drop it here</span>
            <span className="mt-1 text-[13px] text-ink-muted">You can also paste a screenshot (Ctrl/⌘ + V). PNG, JPG or WebP.</span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="Choose an image"
              onChange={(event) => {
                processFile(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </label>

          {pickError && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
              {pickError}
            </p>
          )}

          <ul className="grid gap-3 text-[13px] text-ink-muted sm:grid-cols-3">
            <li className="flex items-start gap-2">
              <ScanText size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-subtle" />
              Finds exams, deadlines and events with their dates, times and places.
            </li>
            <li className="flex items-start gap-2">
              <Sparkles size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-subtle" />
              Works best on screenshots of emails, notices and timetables.
            </li>
            <li className="flex items-start gap-2">
              <Lock size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-subtle" />
              Read on this device. Your image is never uploaded.
            </li>
          </ul>
        </DialogBody>
        <DialogFooter className="justify-between">
          <Button variant="ghost" icon={ScanSearch} onClick={handleTrySample}>
            Try a sample email
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </DialogFooter>
      </>
    )
  }

  // --------------------------------------------------------------- reading
  if (step === 'reading') {
    const percent = Math.round(progress.progress * 100)
    return (
      <>
        <DialogBody className="flex flex-col items-center gap-5 py-8">
          {previewUrl && (
            <img src={previewUrl} alt="The image being read" className="max-h-56 rounded-lg border border-line object-contain shadow-card" />
          )}
          <div className="w-full max-w-sm" aria-live="polite">
            <div className="mb-2 flex justify-between text-[13px]">
              <span className="font-medium text-ink">
                {progress.stage === 'loading' ? 'Preparing text recognition…' : 'Reading the text…'}
              </span>
              <span className="text-ink-subtle tabular">{percent}%</span>
            </div>
            <ProgressBar value={progress.progress} label="Reading progress" />
            {progress.stage === 'loading' && (
              <p className="mt-2 text-[12.5px] text-ink-subtle">The first scan downloads the reader (about 7 MB). After that it’s instant to start.</p>
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={handleCancelReading}>
            Cancel
          </Button>
        </DialogFooter>
      </>
    )
  }

  // ---------------------------------------------------------------- review
  return (
    <>
      <DialogBody className="space-y-4">
        <div className="flex items-start gap-3">
          {previewUrl && (
            <img src={previewUrl} alt="Your image" className="hidden h-20 w-28 shrink-0 rounded-lg border border-line object-cover object-top sm:block" />
          )}
          <div className="min-w-0 text-[13px]">
            <p className="font-medium text-ink">
              {drafts.length
                ? `We found ${drafts.length} ${drafts.length === 1 ? 'item' : 'items'}. Check the details, then add them.`
                : 'We couldn’t find a date in this image.'}
            </p>
            <p className="mt-0.5 text-ink-muted">
              Exams and events go on your schedule. Tasks go on your task list.
            </p>
          </div>
        </div>

        {drafts.length > 0 ? (
          <ol className="space-y-3">
            {drafts.map((draft, index) => (
              <ReviewItem key={draft.key} draft={draft} index={index} today={today} errors={errors[index]} onChange={updateDraft(index)} />
            ))}
          </ol>
        ) : (
          <EmptyState
            icon={ScanSearch}
            title="No dates detected"
            description={ocrText ? 'You can still turn it into a task and fill in the details yourself.' : 'No readable text was found. Try a sharper, straight-on image.'}
            className="py-6"
          >
            {ocrText && (
              <Button className="mt-4" onClick={() => setDrafts([blankDraft(ocrText, today)])}>
                Create a task from it
              </Button>
            )}
          </EmptyState>
        )}

        {ocrText && (
          <details className="group rounded-lg border border-line">
            <summary className="cursor-pointer px-3.5 py-2.5 text-[13px] font-medium text-ink-muted select-none hover:text-ink">
              Show the text we read
            </summary>
            <pre className="max-h-48 overflow-auto border-t border-line px-3.5 py-3 font-sans text-[12.5px] leading-5 whitespace-pre-wrap text-ink-muted">
              {ocrText}
            </pre>
          </details>
        )}
      </DialogBody>
      <DialogFooter className="justify-between">
        <Button variant="ghost" icon={ArrowLeft} onClick={startOver}>
          Another image
        </Button>
        <Button variant="primary" onClick={handleSave} disabled={isSaving || included.length === 0}>
          {included.length === 0 ? 'Nothing selected' : `Add ${included.length} ${included.length === 1 ? 'item' : 'items'}`}
        </Button>
      </DialogFooter>
    </>
  )
}
