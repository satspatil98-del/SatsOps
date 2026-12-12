import { useState } from 'react'
import { FileUp, ImageUp, Lock, ScanSearch, ScanText, Table2 } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { Button } from '../ui/Button.jsx'
import { DialogBody, DialogFooter } from '../ui/Dialog.jsx'

const COPY = {
  photo: {
    icon: ImageUp,
    prompt: 'Choose a photo or drop it here',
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
    detail: 'PDF, Excel (.xlsx), Word (.docx) or CSV, up to 20 MB. Images work too.',
    inputLabel: 'Choose a file',
    sample: 'Try a sample timetable',
    tips: [
      { icon: Table2, text: 'Weekly timetables become classes. A newer version shows what changed.' },
      { icon: ScanText, text: 'Exam schedules, notices and deadline lists become dated items.' },
    ],
  },
}

/** Step 1: choose, drop or paste a photo or file. */
export function CapturePicker({ mode, accept, error, onFile, onTrySample, onClose }) {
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
          <span className="mb-3 grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
            <Icon size={22} aria-hidden="true" />
          </span>
          <span className="text-sm font-medium text-ink">{copy.prompt}</span>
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
          <p role="alert" className="rounded-lg bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </p>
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
