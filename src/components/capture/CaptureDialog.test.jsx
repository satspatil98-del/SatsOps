import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { recognizeImage } from '../../services/ocrService.js'
import { pinToday } from '../../test/fakeToday.js'
import { SAMPLE_EMAIL_TEXT } from '../../test/fixtures/sampleEmail.js'
import { renderApp } from '../../test/renderApp.jsx'

// Real OCR is checked in the browser; here it returns the sample email's text.
vi.mock('../../services/ocrService.js', () => ({
  recognizeImage: vi.fn(),
  cancelRecognition: vi.fn(async () => {}),
}))

// Friday 11 December 2026, 09:00
pinToday()

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
  vi.mocked(recognizeImage).mockResolvedValue({ text: SAMPLE_EMAIL_TEXT, confidence: 95 })
})
afterEach(() => vi.restoreAllMocks())

const image = (name = 'email.png', type = 'image/png') => new File(['fake image bytes'], name, { type })
const captureDialog = () => screen.getByRole('dialog', { name: 'Add from photo' })

async function openCapture(path = '/tasks') {
  renderApp(path)
  await screen.findByRole('heading', { level: 1 })
  fireEvent.click(screen.getAllByRole('button', { name: /^(Add )?from photo$/i })[0])
  return captureDialog()
}

async function uploadAndReview(file = image()) {
  fireEvent.change(within(captureDialog()).getByLabelText('Choose an image'), { target: { files: [file] } })
  return within(captureDialog()).findByRole('button', { name: /^Add \d+ items?$/ })
}

describe('Add from photo', () => {
  it('reads an email, lets you review, and creates exams, revision tasks and tasks', async () => {
    await openCapture()
    const saveButton = await uploadAndReview()
    const dialog = within(captureDialog())

    expect(saveButton.textContent).toBe('Add 4 items')
    const titles = dialog.getAllByLabelText('Title').map((input) => input.value)
    expect(titles).toEqual([
      'Corporate Finance end-term exam',
      'Marketing Analytics end-term exam',
      'Submit Strategic Management project report',
      'Collect hall tickets',
    ])
    expect(dialog.getAllByText('Add 3 revision tasks')).toHaveLength(2)

    // Skip the fourth item and rename the second.
    fireEvent.click(dialog.getByRole('checkbox', { name: 'Item 4' }))
    fireEvent.change(dialog.getAllByLabelText('Title')[1], { target: { value: 'Marketing Analytics final' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add 3 items' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add from photo' })).toBeNull())
    expect(screen.getByText('Added from photo')).toBeTruthy()

    const later = screen.getByRole('region', { name: /^Later/ })
    for (const title of [
      'Submit Strategic Management project report',
      'Revise for Corporate Finance end-term exam (1/3)',
      'Revise for Marketing Analytics final (3/3)',
    ]) {
      expect(within(later).getByRole('checkbox', { name: `Mark “${title}” as done` })).toBeTruthy()
    }
    expect(screen.queryByText('Collect hall tickets')).toBeNull()

    const stored = JSON.parse(window.localStorage.getItem('satsops:v1'))
    const exam = stored.events.find((event) => event.title === 'Corporate Finance end-term exam')
    expect(exam).toMatchObject({ type: 'exam', date: '2027-01-14', startTime: '10:00', endTime: '13:00', location: 'Exam Hall B', source: 'photo' })
    expect(exam.linkedTaskIds).toHaveLength(3)
    const revisionDates = stored.tasks
      .filter((task) => exam.linkedTaskIds.includes(task.id))
      .map((task) => task.dueDate)
      .sort()
    expect(revisionDates).toEqual(['2027-01-09', '2027-01-11', '2027-01-13'])
  })

  it('shows captured exams on the timetable, marked as from a photo', async () => {
    await openCapture('/timetable')
    fireEvent.click(await uploadAndReview())
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add from photo' })).toBeNull())

    const events = screen.getByRole('region', { name: 'Exams and events' })
    const row = within(events).getByRole('button', { name: /Corporate Finance end-term exam/ })
    expect(row.textContent).toMatch(/From photo/)
    expect(row.textContent).toMatch(/in 34 days/)
  })

  it('validates edits before saving', async () => {
    await openCapture()
    await uploadAndReview()
    const dialog = within(captureDialog())
    fireEvent.change(dialog.getAllByLabelText('Title')[0], { target: { value: '  ' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add 4 items' }))
    expect(await dialog.findByText('Give it a name.')).toBeTruthy()
    expect(captureDialog()).toBeTruthy()
  })

  it('offers to keep the text as a task when no dates are found', async () => {
    vi.mocked(recognizeImage).mockResolvedValue({ text: 'Reminder: bring your laptop charger', confidence: 90 })
    await openCapture()
    fireEvent.change(within(captureDialog()).getByLabelText('Choose an image'), { target: { files: [image()] } })
    const dialog = within(captureDialog())
    expect(await dialog.findByText('No dates detected')).toBeTruthy()
    fireEvent.click(dialog.getByRole('button', { name: 'Create a task from it' }))
    expect(dialog.getByLabelText('Title').value).toBe('Reminder: bring your laptop charger')
    expect(dialog.getByRole('button', { name: 'Add 1 item' })).toBeTruthy()
  })

  it('rejects files that are not images', async () => {
    await openCapture()
    fireEvent.change(within(captureDialog()).getByLabelText('Choose an image'), { target: { files: [image('notes.pdf', 'application/pdf')] } })
    expect(await within(captureDialog()).findByText(/Choose an image file/)).toBeTruthy()
    expect(recognizeImage).not.toHaveBeenCalled()
  })

  it('reports OCR failures and lets you try again', async () => {
    vi.mocked(recognizeImage).mockRejectedValue(new Error('worker crashed'))
    await openCapture()
    fireEvent.change(within(captureDialog()).getByLabelText('Choose an image'), { target: { files: [image()] } })
    expect(await within(captureDialog()).findByText(/couldn’t read that image \(worker crashed\)/)).toBeTruthy()
    expect(within(captureDialog()).getByLabelText('Choose an image')).toBeTruthy()
  })

  it('loads the bundled sample email', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, blob: async () => new Blob(['png'], { type: 'image/png' }) })
    await openCapture()
    fireEvent.click(within(captureDialog()).getByRole('button', { name: 'Try a sample email' }))
    await within(captureDialog()).findByRole('button', { name: 'Add 4 items' })
    expect(fetchSpy).toHaveBeenCalledWith('/samples/exam-email.png')
    expect(vi.mocked(recognizeImage).mock.calls[0][0].name).toBe('exam-email.png')
  })
})
