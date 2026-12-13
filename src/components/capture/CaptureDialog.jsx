import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isOutdatedAppError } from '../../lib/appUpdate.js'
import { diffClasses, diffItems, findCompareSource, getSourceKey, MANUAL_SOURCE } from '../../lib/importDiff.js'
import { PhotoError } from '../../lib/photoFile.js'
import { analyseBlocks } from '../../lib/timetableImport.js'
import { cancelReading, FILE_ACCEPT, getFileKind, loadPhoto, PHOTO_ACCEPT, readDocument } from '../../services/documentService.js'
import { useAppActions, useEvents, useFixedEvents, useProfile, useTasks, useToday } from '../../state/hooks.js'
import { Dialog } from '../ui/Dialog.jsx'
import { blankDraft, hasErrors, toClassDrafts, toDrafts, validateClassDraft, validateDraft } from './captureDrafts.js'
import { CapturePicker } from './CapturePicker.jsx'
import { CaptureReading } from './CaptureReading.jsx'
import { CaptureReview } from './CaptureReview.jsx'

const SAMPLES = {
  photo: { url: `${import.meta.env.BASE_URL}samples/exam-email.png`, name: 'exam-email.png', type: 'image/png' },
  file: {
    url: `${import.meta.env.BASE_URL}samples/mba-timetable.xlsx`,
    name: 'mba-timetable.xlsx',
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
}

const COPY = {
  photo: {
    title: 'Add from a photo',
    description: 'A screenshot or photo of an email, notice or timetable. Review what we find before anything is saved.',
  },
  file: {
    title: 'Add from a file',
    description: 'A timetable, exam schedule or notice as a PDF, Excel, Word or CSV file. Review what we find before anything is saved.',
  },
}

/**
 * Add from a photo or a file: read it on this device, compare what we find with
 * what is saved, and let the user review every change before saving.
 * @param {{ mode: 'photo' | 'file' }} props
 */
export function CaptureDialog({ isOpen, onClose, mode = 'photo' }) {
  return (
    <Dialog isOpen={isOpen} onClose={onClose} size="lg" title={COPY[mode].title} description={COPY[mode].description}>
      <CaptureFlow mode={mode} onClose={onClose} />
    </Dialog>
  )
}

/** Earlier uploads (and typed-in classes) to compare a new timetable with, most recent first. */
function useCompareOptions(fixedEvents) {
  return useMemo(() => {
    const latest = new Map()
    for (const event of fixedEvents) {
      const key = getSourceKey(event)
      if (key && (latest.get(key) ?? '') < event.updatedAt) latest.set(key, event.updatedAt)
    }
    const keys = [...latest.keys()].sort((a, b) => latest.get(b).localeCompare(latest.get(a)))
    return [
      { value: '', label: 'Nothing (only add and update)' },
      ...keys.map((key) => ({ value: key, label: key === MANUAL_SOURCE ? 'Classes you typed in' : key })),
    ]
  }, [fixedEvents])
}

function CaptureFlow({ mode, onClose }) {
  const today = useToday()
  const profile = useProfile()
  const fixedEvents = useFixedEvents()
  const events = useEvents()
  const tasks = useTasks()
  const { importReviewedItems } = useAppActions()
  const compareOptions = useCompareOptions(fixedEvents)

  const [step, setStep] = useState('pick') // 'pick' | 'reading' | 'review'
  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [progress, setProgress] = useState({ stage: 'loading', progress: 0 })
  const [result, setResult] = useState(null) // { kind, text, note, analysis }
  const [compareSource, setCompareSource] = useState('')
  const [itemDrafts, setItemDrafts] = useState([])
  const [classDrafts, setClassDrafts] = useState([])
  const [itemErrors, setItemErrors] = useState({})
  const [classErrors, setClassErrors] = useState({})
  const [pickError, setPickError] = useState('')
  const [hasFailedRead, setHasFailedRead] = useState(false) // keep the photo in the box
  const [canRetry, setCanRetry] = useState(false) // Try again could work (not for a photo that can't be opened)
  const [needsReload, setNeedsReload] = useState(false) // this page is older than the live app
  const [isSaving, setIsSaving] = useState(false)
  const runId = useRef(0)
  const controller = useRef(null)

  // Free the preview image, and stop reading if the dialog closes mid-way.
  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl])
  useEffect(
    () => () => {
      runId.current += 1
      if (controller.current) {
        controller.current.abort()
        cancelReading()
      }
    },
    [],
  )

  const compareClasses = useCallback(
    (analysis, source) =>
      toClassDrafts(diffClasses(analysis.classes, fixedEvents, { compareSource: source || null, coveredDays: analysis.coveredDays })),
    [fixedEvents],
  )

  const processFile = useCallback(
    async (picked) => {
      if (!picked) return
      const type = getFileKind(picked)
      const refuse = (message) => {
        setHasFailedRead(false)
        setNeedsReload(false)
        setPickError(message)
      }
      if (type.error) {
        refuse(type.error)
        return
      }
      if (mode === 'photo' && type.kind !== 'image') {
        refuse('Choose a photo or screenshot (PNG, JPG or WebP). For PDFs and documents, use Add from a file.')
        return
      }
      const currentRun = ++runId.current
      const abort = new AbortController()
      controller.current = abort
      setPickError('')
      setHasFailedRead(false)
      setNeedsReload(false)
      setFile(picked)
      setPreviewUrl(null)
      setProgress({ stage: type.kind === 'image' || type.kind === 'pdf' ? 'loading' : 'reading', progress: 0 })
      setStep('reading')
      try {
        let source = picked
        if (type.kind === 'image') {
          // Read a copy held in memory: the phone may change or move the original.
          source = await loadPhoto(picked)
          if (currentRun !== runId.current) return
          setFile(source)
          setPreviewUrl(URL.createObjectURL(source))
        }
        const read = await readDocument(source, {
          signal: abort.signal,
          onProgress: (update) => currentRun === runId.current && setProgress(update),
        })
        if (currentRun !== runId.current) return
        const analysis = analyseBlocks(read.blocks, { today, occupationType: profile.occupationType })
        const sources = compareOptions.map((option) => option.value).filter((value) => value && value !== MANUAL_SOURCE)
        const compareWith = analysis.classes.length ? (findCompareSource(picked.name, sources) ?? '') : ''
        setResult({ kind: read.kind, text: read.text.trim(), note: read.note, analysis })
        setCompareSource(compareWith)
        setClassDrafts(compareClasses(analysis, compareWith))
        setItemDrafts(toDrafts(diffItems(analysis.items, { events, tasks, today }), today))
        setItemErrors({})
        setClassErrors({})
        setStep('review')
      } catch (error) {
        if (currentRun !== runId.current || error.name === 'AbortError') return
        const noun = type.kind === 'image' ? 'photo' : 'file'
        const isOutdated = isOutdatedAppError(error)
        setPickError(
          isOutdated
            ? `SatsOps was updated after you opened this page, so the ${noun} reader couldn’t load. Reload to get the new version, then add the ${noun} again.`
            : error instanceof PhotoError
              ? error.message
              : `We couldn’t read that ${noun}. ${error.message}`,
        )
        setNeedsReload(isOutdated)
        setCanRetry(!isOutdated && !(error instanceof PhotoError))
        setHasFailedRead(true)
        setStep('pick')
      } finally {
        if (currentRun === runId.current) controller.current = null
      }
    },
    [mode, today, profile.occupationType, compareOptions, compareClasses, events, tasks],
  )

  // Paste a screenshot straight from the clipboard.
  useEffect(() => {
    if (step !== 'pick') return undefined
    const handlePaste = (event) => {
      const pasted = [...(event.clipboardData?.files ?? [])].find((item) => item.type.startsWith('image/'))
      if (pasted) {
        event.preventDefault()
        processFile(pasted)
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [step, processFile])

  const handleTrySample = async () => {
    const sample = SAMPLES[mode]
    try {
      const response = await fetch(sample.url)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const blob = await response.blob()
      processFile(new File([blob], sample.name, { type: sample.type }))
    } catch (error) {
      setPickError(`The sample couldn’t be loaded (${error.message}).`)
    }
  }

  const handleCancelReading = async () => {
    runId.current += 1
    controller.current?.abort()
    controller.current = null
    await cancelReading()
    setStep('pick')
  }

  const startOver = () => {
    setResult(null)
    setItemDrafts([])
    setClassDrafts([])
    setFile(null)
    setPreviewUrl(null)
    setStep('pick')
  }

  const handleCompareChange = (source) => {
    setCompareSource(source)
    setClassDrafts(compareClasses(result.analysis, source))
    setClassErrors({})
  }

  const updateItem = (key) => (next) => {
    setItemDrafts((current) => current.map((draft) => (draft.key === key ? next : draft)))
    if (itemErrors[key]) setItemErrors((current) => ({ ...current, [key]: validateDraft(next) }))
  }
  const updateClass = (key) => (next) => {
    setClassDrafts((current) => current.map((draft) => (draft.key === key ? next : draft)))
    if (classErrors[key]) setClassErrors((current) => ({ ...current, [key]: validateClassDraft(next) }))
  }

  const handleSave = async () => {
    const nextItemErrors = Object.fromEntries(itemDrafts.map((draft) => [draft.key, draft.isIncluded ? validateDraft(draft) : {}]))
    const nextClassErrors = Object.fromEntries(classDrafts.map((draft) => [draft.key, draft.isIncluded ? validateClassDraft(draft) : {}]))
    setItemErrors(nextItemErrors)
    setClassErrors(nextClassErrors)
    if ([...Object.values(nextItemErrors), ...Object.values(nextClassErrors)].some(hasErrors)) return
    setIsSaving(true)
    const trim = (draft) => ({ ...draft, title: draft.title.trim(), location: draft.location.trim() })
    const saved = await importReviewedItems(
      {
        items: itemDrafts.filter((draft) => draft.isIncluded).map(trim),
        // Classes already saved are passed too, so they are linked to this upload.
        classes: classDrafts.filter((draft) => draft.isIncluded || draft.status === 'unchanged').map(trim),
        source: result.kind === 'image' ? 'photo' : 'file',
        sourceFile: file?.name ?? null,
      },
      today,
    )
    setIsSaving(false)
    if (saved) onClose()
  }

  if (step === 'pick') {
    return (
      <CapturePicker
        mode={mode}
        accept={mode === 'photo' ? PHOTO_ACCEPT : FILE_ACCEPT}
        error={pickError}
        failedFile={hasFailedRead && file ? { file, previewUrl } : null}
        needsReload={needsReload}
        onRetry={canRetry ? () => processFile(file) : null}
        onFile={processFile}
        onTrySample={handleTrySample}
        onClose={onClose}
      />
    )
  }

  if (step === 'reading') {
    return <CaptureReading file={file} previewUrl={previewUrl} progress={progress} onCancel={handleCancelReading} />
  }

  return (
    <CaptureReview
      kind={result.kind}
      fileName={file?.name}
      previewUrl={previewUrl}
      note={result.note}
      text={result.text}
      today={today}
      classDrafts={classDrafts}
      itemDrafts={itemDrafts}
      classErrors={classErrors}
      itemErrors={itemErrors}
      compare={{ value: compareSource, options: compareOptions, onChange: handleCompareChange }}
      onChangeClass={updateClass}
      onChangeItem={updateItem}
      onCreateBlank={() => setItemDrafts([blankDraft(result.text, today)])}
      onBack={startOver}
      onSave={handleSave}
      isSaving={isSaving}
    />
  )
}
