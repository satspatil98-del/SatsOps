import { useState } from 'react'
import { HeartHandshake, Loader2, Send } from 'lucide-react'
import { APP_VERSION } from '../../config/supabase.js'
import { FEEDBACK_MAX_LENGTH, getDeviceType, validateFeedbackInput } from '../../lib/feedback.js'
import { useAccount } from '../../state/hooks.js'
import { Button } from '../ui/Button.jsx'
import { Dialog, DialogBody, DialogFooter } from '../ui/Dialog.jsx'
import { Field, TextArea } from '../ui/FormControls.jsx'
import { useToast } from '../ui/toast/useToast.js'
import { RatingInput } from './RatingInput.jsx'

function FeedbackForm({ page, onClose }) {
  const { sendFeedback } = useAccount()
  const { notify } = useToast()
  const [rating, setRating] = useState(0)
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState({})
  const [sendError, setSendError] = useState(null)
  const [isSending, setIsSending] = useState(false)

  const messageHint = `Ideas, problems, what you liked. ${message.trim().length}/${FEEDBACK_MAX_LENGTH}`

  const handleSubmit = async (event) => {
    event.preventDefault()
    const result = validateFeedbackInput({ rating, message })
    setErrors(result.errors)
    if (!result.isValid) return
    setIsSending(true)
    setSendError(null)
    try {
      await sendFeedback(result.values, { page, device: getDeviceType(window.innerWidth), appVersion: APP_VERSION })
      notify({ title: 'Thanks for your feedback', description: 'It helps decide what comes next.', icon: HeartHandshake })
      onClose()
    } catch (error) {
      setSendError(error.message)
      setIsSending(false)
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit}>
      <DialogBody className="space-y-5">
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink">How useful is SatsOps so far?</legend>
          <RatingInput
            name="feedback-rating"
            value={rating}
            onChange={setRating}
            error={errors.rating}
            describedBy={errors.rating ? 'feedback-rating-error' : undefined}
          />
          {errors.rating && (
            <p id="feedback-rating-error" className="mt-1.5 text-[12.5px] text-rose-600 dark:text-rose-400">
              {errors.rating}
            </p>
          )}
        </fieldset>

        <Field
          label="Anything to add?"
          htmlFor="feedback-message"
          optional
          error={errors.message}
          hint={messageHint}
        >
          <TextArea
            id="feedback-message"
            rows={5}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            error={errors.message}
            hint={messageHint}
            placeholder="For example: adding my timetable from a PDF was easy, but I couldn’t find…"
          />
        </Field>

        <p className="text-[12.5px] text-ink-subtle">Sent with your name and the page you’re on.</p>

        {sendError && (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
          >
            {sendError}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={isSending} icon={isSending ? undefined : Send}>
          {isSending && <Loader2 size={16} aria-hidden="true" className="animate-spin" />}
          {isSending ? 'Sending…' : 'Send feedback'}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Rating and comment from a tester, saved to the shared feedback table. `page` is where it was opened. */
export function FeedbackDialog({ isOpen, onClose, page }) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      title="Send feedback"
      description="What’s working and what isn’t? It goes straight to the person who shared SatsOps."
    >
      <FeedbackForm page={page} onClose={onClose} />
    </Dialog>
  )
}
