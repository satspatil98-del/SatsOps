import { useState } from 'react'
import { FileText, FileUp, ImageUp, Lock, RotateCw, ScanSearch, ScanText, Table2 } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { Button } from '../ui/Button.jsx'
import { DialogBody, DialogFooter } from '../ui/Dialog.jsx'

const COPY = {
  photo: {
    icon: ImageUp,
    prompt: 'Choose a photo or drop it here',
    retryPrompt: 'Choose another photo or drop it here',
    detail: 'Take one with your camera, pick a screenshot, or paste it (Ctrl/⌘ + V).',
    inputLabel: 'Choose a photo',
    sample: 'Try a sample email',
    tips: [
      { icon: ScanText, text: 'Finds exams, deadlines and events with their dates, times and places.' },
      { icon: Table2, text: 'A clear, straight photo of a weekly timetable becomes your classes.' },
    ],
  },
  file: {
    icon: FileUp,
    prompt: 'Choose a file or drop it here',
    retryPrompt: 'Choose another file or drop it here',
    detail: 'PDF, Excel (.xlsx), Word (.docx) or CSV, up to 20 MB. Images work too.',
    inputLabel: 'Choose a file',
    sample: 'Try a sample timetable',
    tips: [
      { icon: Table2, text: 'Weekly timetables become classes. A newer version shows what changed.' },
      { icon: ScanText, text: 'Exam schedules, notices and deadline lists become dated items.' },
    ],
  },
}

/**
 * The photo or file that couldn't be read, kept in the box so it can be tried
 * again. A photo the browser can't show appears by its name instead.
 */
function FailedFile({ file, previewUrl }) {
  const [canShow, setCanShow] = useState(true)
  if (previewUrl && canShow) {
    return (
      <img
        src={previewUrl}
        alt={`Your photo: ${file.name}`}
        onError={() => setCanShow(false)}
        className="mb-3 max-h-40 max-w-full rounded-lg border border-line object-contain shadow-card"
      />
    )
  }
  return (
    <span className="mb-3 flex max-w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-3 py-2 shadow-card">
      <FileText size={18} aria-hidden="true" className="shrink-0 text-brand-600 dark:text-brand-300" />
      <span className="truncate text-[13px] font-medium text-ink">{file.name}</span>
    </span>
  )
}

/**
 * Step 1: choose, drop or paste a photo or file. After a failed read the
 * photo stays in the box with Try again when trying again could help (onRetry),
 * or Reload page when the app was updated while this page was open.
 */
export function CapturePicker({ mode, accept, error, failedFile, needsReload, onRetry, onFile, onTrySample, onClose }) {
  const [isDragging, setIsDragging] = useState(false)
  const copy = COPY[mode]
  const Icon = copy.icon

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
            onFile(event.dataTransfer.files?.[0])
          }}
          className={cn(
            'flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors duration-150 focus-within:border-brand-500',
            isDragging ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-500/10' : 'border-line-strong hover:border-brand-400 hover:bg-surface-hover',
          )}
        >
          {failedFile ? (
            <FailedFile key={failedFile.previewUrl ?? failedFile.file.name} {...failedFile} />
          ) : (
            <span className="mb-3 grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
              <Icon size={22} aria-hidden="true" />
            </span>
          )}
          <span className="text-sm font-medium text-ink">{failedFile ? copy.retryPrompt : copy.prompt}</span>
          <span className="mt-1 text-[13px] text-ink-muted">{copy.detail}</span>
          <input
            type="file"
            accept={accept}
            className="sr-only"
            aria-label={copy.inputLabel}
            onChange={(event) => {
              onFile(event.target.files?.[0])
              event.target.value = ''
            }}
          />
        </label>

        {error && (
          <div className="flex flex-col gap-2.5 rounded-lg bg-rose-50 px-3.5 py-2.5 sm:flex-row sm:items-center sm:gap-4 dark:bg-rose-500/10">
            <p role="alert" className="flex-1 text-[13px] text-rose-700 dark:text-rose-300">
              {error}
            </p>
            {needsReload ? (
              <Button variant="primary" icon={RotateCw} className="self-start sm:self-auto" onClick={() => window.location.reload()}>
                Reload page
              </Button>
            ) : (
              failedFile &&
              onRetry && (
                <Button variant="secondary" icon={RotateCw} className="self-start sm:self-auto" onClick={onRetry}>
                  Try again
                </Button>
              )
            )}
          </div>
        )}

        <ul className="grid gap-3 text-[13px] text-ink-muted sm:grid-cols-3">
          {copy.tips.map(({ icon: TipIcon, text }) => (
            <li key={text} className="flex items-start gap-2">
              <TipIcon size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-subtle" />
              {text}
            </li>
          ))}
          <li className="flex items-start gap-2">
            <Lock size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-subtle" />
            Read on this device. Nothing is uploaded, and nothing is saved until you confirm.
          </li>
        </ul>
      </DialogBody>
      <DialogFooter className="justify-between">
        <Button variant="ghost" icon={ScanSearch} onClick={onTrySample}>
          {copy.sample}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </DialogFooter>
    </>
  )
}
