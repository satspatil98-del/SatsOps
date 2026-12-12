/** Feedback from testers: the rating scale, validation and the context sent with it. Pure functions only. */

export const FEEDBACK_RATINGS = [
  { value: 1, label: 'Not useful yet' },
  { value: 2, label: 'Needs work' },
  { value: 3, label: 'Okay' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Love it' },
]

export const FEEDBACK_MAX_LENGTH = 2000

/** Validate the feedback form. Returns `{ values, errors, isValid }`. */
export function validateFeedbackInput(input) {
  const values = {
    rating: Number(input.rating),
    message: (input.message ?? '').trim(),
  }
  const errors = {}
  if (!FEEDBACK_RATINGS.some((option) => option.value === values.rating)) errors.rating = 'Choose a rating.'
  if (values.message.length > FEEDBACK_MAX_LENGTH) {
    errors.message = `Keep it under ${FEEDBACK_MAX_LENGTH} characters (now ${values.message.length}).`
  }
  return { values, errors, isValid: Object.keys(errors).length === 0 }
}

/** 'phone', 'tablet' or 'desktop', from the window width (matches the app's md and lg breakpoints). */
export function getDeviceType(width) {
  if (width < 768) return 'phone'
  if (width < 1024) return 'tablet'
  return 'desktop'
}

/** A row for the `feedback` table. `user_id` is filled in by the database. */
export function toFeedbackRow(values, { page, device, appVersion }) {
  return {
    rating: values.rating,
    message: values.message || null,
    page: page || null,
    device: device || null,
    app_version: appVersion || null,
  }
}
