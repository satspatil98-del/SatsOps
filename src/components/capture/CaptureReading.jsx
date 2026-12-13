import { useState } from 'react'
import { FileText } from 'lucide-react'
import { Button } from '../ui/Button.jsx'
import { DialogBody, DialogFooter } from '../ui/Dialog.jsx'
import { ProgressBar } from '../ui/ProgressBar.jsx'

const formatSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/** Step 2: the photo or file being read, with progress and a way out. */
export function CaptureReading({ file, previewUrl, progress, onCancel }) {
  const percent = Math.round(progress.progress * 100)
  const [canShowPhoto, setCanShowPhoto] = useState(true)
  const isImage = Boolean(previewUrl)
  return (
    <>
      <DialogBody className="flex flex-col items-center gap-5 py-8">
        {isImage && canShowPhoto ? (
          <img
            src={previewUrl}
            alt="The photo being read"
            onError={() => setCanShowPhoto(false)}
            className="max-h-56 rounded-lg border border-line object-contain shadow-card"
          />
        ) : (
          <div className="flex max-w-full items-center gap-3 rounded-xl border border-line bg-surface-muted/60 px-4 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
              <FileText size={18} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-ink">{file?.name}</span>
              <span className="block text-[12.5px] text-ink-subtle tabular">{file ? formatSize(file.size) : ''}</span>
            </span>
          </div>
        )}
        <div className="w-full max-w-sm" aria-live="polite">
          <div className="mb-2 flex justify-between text-[13px]">
            <span className="font-medium text-ink">
              {progress.stage === 'loading' ? 'Getting the reader ready…' : isImage ? 'Reading the text…' : 'Reading the file…'}
            </span>
            <span className="text-ink-subtle tabular">{percent}%</span>
          </div>
          <ProgressBar value={progress.progress} label="Reading progress" />
          {progress.stage === 'loading' && (
            <p className="mt-2 text-[12.5px] text-ink-subtle">The first time, this downloads the reader. After that it starts straight away.</p>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </DialogFooter>
    </>
  )
}
