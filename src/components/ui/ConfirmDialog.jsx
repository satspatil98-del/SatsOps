import { useState } from 'react'
import { Button } from './Button.jsx'
import { Dialog, DialogBody, DialogFooter } from './Dialog.jsx'

/** "Are you sure?" dialog for destructive actions. `onConfirm` may be async. */
export function ConfirmDialog({ isOpen, onClose, title, message, confirmLabel = 'Delete', onConfirm }) {
  return (
    <Dialog isOpen={isOpen} onClose={onClose} title={title} size="sm">
      <ConfirmContent message={message} confirmLabel={confirmLabel} onConfirm={onConfirm} onClose={onClose} />
    </Dialog>
  )
}

function ConfirmContent({ message, confirmLabel, onConfirm, onClose }) {
  const [isWorking, setIsWorking] = useState(false)

  const handleConfirm = async () => {
    setIsWorking(true)
    await onConfirm()
    setIsWorking(false)
    onClose()
  }

  return (
    <>
      <DialogBody>
        <p className="text-sm text-ink-muted">{message}</p>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" onClick={handleConfirm} disabled={isWorking}>
          {confirmLabel}
        </Button>
      </DialogFooter>
    </>
  )
}
