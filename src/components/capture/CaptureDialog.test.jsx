import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describePhotoProblem, PhotoError } from '../../lib/photoFile.js'
import { recognizeImage, recognizeTable } from '../../services/ocrService.js'
import { chooseAdd } from '../../test/addMenu.js'
import { pinToday } from '../../test/fakeToday.js'
import { EXAM_GRID_AFTER, EXAM_GRID_HEADING, EXAM_GRID_ROWS } from '../../test/fixtures/examGrid.js'
import { SAMPLE_EMAIL_TEXT } from '../../test/fixtures/sampleEmail.js'
import { renderApp } from '../../test/renderApp.jsx'

// Real OCR is checked in the browser; here it returns the sample email's text
// (an email has no ruled table, so the table reader finds nothing).
vi.mock('../../services/ocrService.js', () => ({
  recognizeImage: vi.fn(),
  recognizeTable: vi.fn(),
  cancelRecognition: vi.fn(async () => {}),
}))

// Friday 11 December 2026, 09:00
pinToday()

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
  vi.mocked(recognizeImage).mockResolvedValue({ text: SAMPLE_EMAIL_TEXT, confidence: 95 })
  vi.mocked(recognizeTable).mockResolvedValue(null)
})
afterEach(() => vi.restoreAllMocks())

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const image = (name = 'email.png', type = 'image/png') => new File(['fake image bytes'], name, { type })
const fixture = (path, name, type) => new File([readFileSync(new URL(path, import.meta.url))], name, { type })
const timetableXlsx = () => fixture('../../../public/samples/mba-timetable.xlsx', 'mba-timetable.xlsx', XLSX_TYPE)
const revisedDocx = () => fixture('../../test/fixtures/revised-timetable.docx', 'revised-timetable.docx', DOCX_TYPE)

const photoDialog = () => screen.getByRole('dialog', { name: 'Add from a photo' })
const fileDialog = () => screen.getByRole('dialog', { name: 'Add from a file' })

async function open(option, path = '/tasks') {
  renderApp(path)
  await screen.findByRole('heading', { level: 1 })
  chooseAdd(option)
}

async function uploadPhoto(file = image()) {
  fireEvent.change(within(photoDialog()).getByLabelText('Choose a photo'), { target: { files: [file] } })
  return within(photoDialog()).findByRole('button', { name: /^Add \d+ items?$/ })
}

async function uploadFile(file) {
  fireEvent.change(within(fileDialog()).getByLabelText('Choose a file'), { target: { files: [file] } })
  return within(fileDialog()).findByRole('button', { name: /^(Add \d+ items?|Save \d+ changes?)$/ })
}

describe('Add from a photo', () => {
  it('reads an email, lets you review, and creates exams, revision tasks and tasks', async () => {
    await open('From a photo')
    const saveButton = await uploadPhoto()
    const dialog = within(photoDialog())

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

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add from a photo' })).toBeNull())
    expect(screen.getByText('Saved from your photo')).toBeTruthy()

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
    const task = stored.tasks.find((item) => item.title === 'Submit Strategic Management project report')
    expect(task).toMatchObject({ source: 'photo', sourceFile: 'email.png' })
  })

  it('shows captured exams on the timetable, marked as from a photo', async () => {
    await open('From a photo', '/timetable')
    fireEvent.click(await uploadPhoto())
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add from a photo' })).toBeNull())

    const events = screen.getByRole('region', { name: 'Exams and events' })
    const row = within(events).getByRole('button', { name: /Corporate Finance end-term exam/ })
    expect(row.textContent).toMatch(/From photo/)
    expect(row.textContent).toMatch(/in 34 days/)
  })

  it('reads a photo of an exam timetable cell by cell into timed exams', async () => {
    vi.mocked(recognizeTable).mockResolvedValue({ before: EXAM_GRID_HEADING, rows: EXAM_GRID_ROWS, after: EXAM_GRID_AFTER })
    await open('From a photo')
    const saveButton = await uploadPhoto(image('exam-timetable.jpg', 'image/jpeg'))
    const dialog = within(photoDialog())

    expect(recognizeImage).not.toHaveBeenCalled()
    expect(dialog.getByText('We found 12 exams.')).toBeTruthy()
    expect(saveButton.textContent).toBe('Add 12 items')
    const titles = dialog.getAllByLabelText('Title').map((input) => input.value)
    expect(titles.slice(0, 2)).toEqual(['Corporate Valuation and Restructuring final exam', 'Negotiation Skills final exam'])
    expect(titles.some((title) => /university|november/i.test(title))).toBe(false)

    fireEvent.click(saveButton)
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add from a photo' })).toBeNull())
    const stored = JSON.parse(window.localStorage.getItem('satsops:v1'))
    expect(stored.events.filter((event) => event.type === 'exam' && event.source === 'photo')).toHaveLength(12)
    expect(stored.events.find((event) => event.title === 'Public Economics final exam')).toMatchObject({
      date: '2027-01-15',
      startTime: '09:00',
      endTime: '11:00',
      source: 'photo',
      sourceFile: 'exam-timetable.jpg',
    })
  })

  it('validates edits before saving', async () => {
    await open('From a photo')
    await uploadPhoto()
    const dialog = within(photoDialog())
    fireEvent.change(dialog.getAllByLabelText('Title')[0], { target: { value: '  ' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add 4 items' }))
    expect(await dialog.findByText('Give it a name.')).toBeTruthy()
    expect(photoDialog()).toBeTruthy()
  })

  it('offers to keep the text as a task when no dates are found', async () => {
    vi.mocked(recognizeImage).mockResolvedValue({ text: 'Reminder: bring your laptop charger', confidence: 90 })
    await open('From a photo')
    fireEvent.change(within(photoDialog()).getByLabelText('Choose a photo'), { target: { files: [image()] } })
    const dialog = within(photoDialog())
    expect(await dialog.findByText('Nothing to add yet')).toBeTruthy()
    fireEvent.click(dialog.getByRole('button', { name: 'Create a task from it' }))
    expect(dialog.getByLabelText('Title').value).toBe('Reminder: bring your laptop charger')
    expect(dialog.getByRole('button', { name: 'Add 1 item' })).toBeTruthy()
  })

  it('sends documents to Add from a file', async () => {
    await open('From a photo')
    fireEvent.change(within(photoDialog()).getByLabelText('Choose a photo'), { target: { files: [image('notes.pdf', 'application/pdf')] } })
    expect(await within(photoDialog()).findByText(/use Add from a file/)).toBeTruthy()
    expect(recognizeImage).not.toHaveBeenCalled()
    expect(within(photoDialog()).queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('reports OCR failures, keeps the photo in the box and tries it again', async () => {
    vi.mocked(recognizeImage).mockRejectedValueOnce(new Error('The worker crashed.'))
    await open('From a photo')
    fireEvent.change(within(photoDialog()).getByLabelText('Choose a photo'), { target: { files: [image()] } })
    const dialog = within(photoDialog())
    expect(await dialog.findByText('We couldn’t read that photo. The worker crashed.')).toBeTruthy()

    // The photo stays in the box; another one can still be chosen.
    expect(dialog.getByRole('img', { name: 'Your photo: email.png' }).getAttribute('src')).toBe('blob:preview')
    expect(dialog.getByText('Choose another photo or drop it here')).toBeTruthy()
    expect(dialog.getByLabelText('Choose a photo')).toBeTruthy()
    expect(dialog.queryByRole('button', { name: 'Reload page' })).toBeNull()

    fireEvent.click(dialog.getByRole('button', { name: 'Try again' }))
    expect(await dialog.findByRole('button', { name: 'Add 4 items' })).toBeTruthy()
    expect(recognizeImage).toHaveBeenCalledTimes(2)
    expect(vi.mocked(recognizeImage).mock.calls[1][0].name).toBe('email.png')
  })

  it('reads a copy of the photo, so Try again still works after the phone changes the original', async () => {
    vi.mocked(recognizeImage).mockRejectedValueOnce(new Error('The worker crashed.'))
    const original = image('1000501210.jpg', 'image/jpeg')
    await open('From a photo')
    fireEvent.change(within(photoDialog()).getByLabelText('Choose a photo'), { target: { files: [original] } })
    const dialog = within(photoDialog())
    await dialog.findByText('We couldn’t read that photo. The worker crashed.')

    // The camera finishes saving and the browser can no longer read the file it was given.
    original.arrayBuffer = () => Promise.reject(new DOMException('The requested file could not be read.', 'NotReadableError'))
    fireEvent.click(dialog.getByRole('button', { name: 'Try again' }))
    expect(await dialog.findByRole('button', { name: 'Add 4 items' })).toBeTruthy()
    const [first, second] = vi.mocked(recognizeImage).mock.calls.map(([file]) => file)
    expect(first).not.toBe(original)
    expect(second.name).toBe('1000501210.jpg')
    expect(await second.text()).toBe('fake image bytes')
  })

  it('explains a photo the phone won’t let us open, and asks for it again', async () => {
    const photo = image('1000501210.jpg', 'image/jpeg')
    photo.arrayBuffer = () => Promise.reject(new DOMException('The requested file could not be read.', 'NotReadableError'))
    await open('From a photo')
    fireEvent.change(within(photoDialog()).getByLabelText('Choose a photo'), { target: { files: [photo] } })
    const dialog = within(photoDialog())

    expect((await dialog.findByRole('alert')).textContent).toBe(describePhotoProblem('unreadable'))
    expect(dialog.getByText('1000501210.jpg')).toBeTruthy()
    expect(dialog.queryByRole('img')).toBeNull()
    expect(dialog.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(dialog.getByText('Choose another photo or drop it here')).toBeTruthy()
    expect(recognizeTable).not.toHaveBeenCalled()
    expect(recognizeImage).not.toHaveBeenCalled()
  })

  it('explains an empty photo', async () => {
    await open('From a photo')
    fireEvent.change(within(photoDialog()).getByLabelText('Choose a photo'), { target: { files: [new File([], 'cloud.jpg', { type: 'image/jpeg' })] } })
    expect((await within(photoDialog()).findByRole('alert')).textContent).toBe(describePhotoProblem('empty'))
    expect(recognizeTable).not.toHaveBeenCalled()
  })

  it('explains a HEIC photo the browser can’t open, by name instead of a broken picture', async () => {
    vi.mocked(recognizeTable).mockRejectedValueOnce(new PhotoError('format', 'heic'))
    await open('From a photo')
    fireEvent.change(within(photoDialog()).getByLabelText('Choose a photo'), { target: { files: [image('IMG_0001.heic', 'image/heic')] } })
    const dialog = within(photoDialog())

    expect((await dialog.findByRole('alert')).textContent).toBe(
      'This photo is saved as HEIC, which this browser can’t open. Take a screenshot of it and add that, or set your camera to save photos as JPEG.',
    )
    expect(dialog.queryByRole('button', { name: 'Try again' })).toBeNull()
    fireEvent.error(dialog.getByRole('img', { name: 'Your photo: IMG_0001.heic' }))
    expect(dialog.queryByRole('img')).toBeNull()
    expect(dialog.getByText('IMG_0001.heic')).toBeTruthy()
  })

  it('asks for a reload when the app was updated after the page was opened', async () => {
    vi.mocked(recognizeImage).mockRejectedValueOnce(
      new TypeError('Failed to fetch dynamically imported module: https://example.github.io/SatsOps/assets/src-CGePjifg.js'),
    )
    await open('From a photo')
    fireEvent.change(within(photoDialog()).getByLabelText('Choose a photo'), { target: { files: [image()] } })
    const dialog = within(photoDialog())

    expect((await dialog.findByRole('alert')).textContent).toBe(
      'SatsOps was updated after you opened this page, so the photo reader couldn’t load. Reload to get the new version, then add the photo again.',
    )
    expect(dialog.getByRole('button', { name: 'Reload page' })).toBeTruthy()
    expect(dialog.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(dialog.getByRole('img', { name: 'Your photo: email.png' })).toBeTruthy()
  })

  it('loads the bundled sample email', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, blob: async () => new Blob(['png'], { type: 'image/png' }) })
    await open('From a photo')
    fireEvent.click(within(photoDialog()).getByRole('button', { name: 'Try a sample email' }))
    await within(photoDialog()).findByRole('button', { name: 'Add 4 items' })
    expect(fetchSpy).toHaveBeenCalledWith('/samples/exam-email.png')
    expect(vi.mocked(recognizeImage).mock.calls[0][0].name).toBe('exam-email.png')
  })
})

describe('Add from a file', () => {
  it('imports a timetable workbook: new and changed classes, and exams', async () => {
    await open('From a file', '/timetable')
    const saveButton = await uploadFile(timetableXlsx())
    const dialog = within(fileDialog())

    expect(dialog.getByText('We found 8 classes and 3 exams.')).toBeTruthy()
    expect(dialog.getByText(/5 new · 1 changed · 5 already saved/)).toBeTruthy()
    expect(saveButton.textContent).toBe('Save 6 changes')

    // The sample timetable moves the placement session from Friday to Wednesday.
    expect(dialog.getByRole('checkbox', { name: 'Update Placement Prep Session' }).checked).toBe(true)
    expect(dialog.getByText('Was: Fri · 2:00 pm–3:30 pm · Auditorium')).toBeTruthy()
    expect(dialog.getByRole('checkbox', { name: 'Add Digital Marketing (elective)' }).checked).toBe(true)
    expect(dialog.getByText('5 classes already on your timetable')).toBeTruthy()

    // Edit a class before saving.
    const editButton = dialog.getByRole('button', { name: 'Edit Business Communication' })
    fireEvent.click(editButton)
    fireEvent.change(within(editButton.closest('li')).getByLabelText(/^Location/), { target: { value: 'Room 112' } })
    fireEvent.click(saveButton)
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add from a file' })).toBeNull())
    expect(screen.getByText('Saved from your file')).toBeTruthy()
    expect(screen.getByText('2 classes, 3 exams, 9 revision tasks, 1 updated')).toBeTruthy()

    const stored = JSON.parse(window.localStorage.getItem('satsops:v1'))
    const byTitle = (title) => stored.fixedEvents.find((event) => event.title === title)
    expect(byTitle('Business Communication')).toMatchObject({ daysOfWeek: [1], location: 'Room 112', source: 'file', sourceFile: 'mba-timetable.xlsx' })
    expect(byTitle('Placement Prep Session')).toMatchObject({ daysOfWeek: [3], startTime: '14:00', endTime: '15:00', category: 'session' })
    // Classes that already matched are linked to the file, so a newer version can be compared.
    expect(byTitle('Corporate Strategy').sourceFile).toBe('mba-timetable.xlsx')
    expect(byTitle('Football practice').sourceFile).toBeNull()
    expect(stored.events.filter((event) => event.sourceFile === 'mba-timetable.xlsx').map((event) => event.title)).toEqual([
      'Corporate Strategy end-term exam',
      'Business Analytics end-term exam',
      'Marketing Management end-term exam',
    ])
  })

  it('compares a revised timetable with the earlier file and moves a rescheduled quiz', async () => {
    await open('From a file', '/timetable')
    fireEvent.click(await uploadFile(timetableXlsx()))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add from a file' })).toBeNull())

    chooseAdd('From a file')
    await uploadFile(revisedDocx())
    const dialog = within(fileDialog())

    expect(dialog.getByLabelText('Compare with').value).toBe('mba-timetable.xlsx')
    expect(dialog.getByRole('checkbox', { name: 'Update Marketing Management' })).toBeTruthy()
    expect(dialog.getByRole('checkbox', { name: 'Update Business Communication' })).toBeTruthy()
    expect(dialog.getByRole('checkbox', { name: 'Remove Placement Prep Session' }).checked).toBe(true)
    // Tuesday and Thursday aren't in the revised timetable, so their classes aren't touched.
    expect(dialog.queryByRole('checkbox', { name: /Financial Modelling Lab/ })).toBeNull()
    expect(dialog.getByText('Was: Tue 15 Dec · 4:30 pm–5:15 pm · Computer Lab 2')).toBeTruthy()

    fireEvent.click(dialog.getByRole('button', { name: 'Save 4 changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add from a file' })).toBeNull())

    const stored = JSON.parse(window.localStorage.getItem('satsops:v1'))
    const titles = stored.fixedEvents.map((event) => event.title)
    expect(titles).not.toContain('Placement Prep Session')
    expect(stored.fixedEvents.find((event) => event.title === 'Marketing Management').daysOfWeek).toEqual([1])
    expect(stored.fixedEvents.find((event) => event.title === 'Business Communication').daysOfWeek).toEqual([1, 3])
    expect(stored.fixedEvents.find((event) => event.title === 'Financial Modelling Lab').daysOfWeek).toEqual([2, 4])
    const quiz = stored.events.filter((event) => event.title === 'Business Analytics quiz')
    expect(quiz).toHaveLength(1)
    expect(quiz[0]).toMatchObject({ date: '2026-12-17', startTime: '16:30', endTime: '17:15' })
  })

  it('stops removals when you compare with nothing', async () => {
    await open('From a file', '/timetable')
    fireEvent.click(await uploadFile(timetableXlsx()))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add from a file' })).toBeNull())
    chooseAdd('From a file')
    await uploadFile(revisedDocx())
    const dialog = within(fileDialog())

    fireEvent.change(dialog.getByLabelText('Compare with'), { target: { value: '' } })
    expect(dialog.queryByRole('checkbox', { name: /^Remove/ })).toBeNull()
  })

  it('explains files it cannot read', async () => {
    await open('From a file')
    fireEvent.change(within(fileDialog()).getByLabelText('Choose a file'), {
      target: { files: [new File(['x'], 'timetable.xls', { type: 'application/vnd.ms-excel' })] },
    })
    expect(await within(fileDialog()).findByText(/save it as \.xlsx/)).toBeTruthy()

    fireEvent.change(within(fileDialog()).getByLabelText('Choose a file'), {
      target: { files: [new File(['not a zip'], 'broken.xlsx', { type: XLSX_TYPE })] },
    })
    expect(await within(fileDialog()).findByText(/We couldn’t read that file\. This file isn’t a valid Office document\./)).toBeTruthy()
  })

  it('loads the bundled sample timetable', async () => {
    const sample = timetableXlsx()
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, blob: async () => sample })
    await open('From a file', '/schedule')
    fireEvent.click(within(fileDialog()).getByRole('button', { name: 'Try a sample timetable' }))
    expect(await within(fileDialog()).findByText('We found 8 classes and 3 exams.')).toBeTruthy()
    expect(fetchSpy).toHaveBeenCalledWith('/samples/mba-timetable.xlsx')
  })
})

describe('Add menu', () => {
  it('opens from the keyboard, moves with the arrow keys and closes with Escape', async () => {
    renderApp('/tasks')
    await screen.findByRole('heading', { level: 1 })
    const button = screen.getByRole('button', { name: 'Add' })
    fireEvent.keyDown(button, { key: 'ArrowDown' })
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Task' }))

    fireEvent.keyDown(document.activeElement, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'From a file' }))
    fireEvent.keyDown(document.activeElement, { key: 'Home' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Task' }))

    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(button)
  })
})
