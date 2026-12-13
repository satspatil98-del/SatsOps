/**
 * Read a photo or file into document blocks for the importer, entirely on this
 * device. Spreadsheets, Word documents and CSV files are unpacked by our own
 * readers in lib/; PDFs use PDF.js (loaded on demand); photos and scanned PDF
 * pages go through text recognition (ocrService).
 *
 * Block shape: { kind: 'text', text } | { kind: 'table', rows: string[][] }
 */
import { parseCsv } from '../lib/csv.js'
import { readDocx } from '../lib/docx.js'
import { MAX_PHOTO_MB, PhotoError } from '../lib/photoFile.js'
import { layoutBlocks } from '../lib/pdfLayout.js'
import { readWeeklyTable } from '../lib/timetableImport.js'
import { readXlsx } from '../lib/xlsx.js'
import { cancelRecognition, recognizeImage, recognizeTable } from './ocrService.js'

export const MAX_FILE_BYTES = 20 * 1024 * 1024
const MAX_PDF_PAGES = 20
const SCAN_WIDTH = 2000

/** File types the "From a file" picker offers. */
export const FILE_ACCEPT = '.pdf,.xlsx,.xlsm,.csv,.tsv,.txt,.docx,image/*'
export const PHOTO_ACCEPT = 'image/*'

const EXTENSIONS = {
  // HEIC opens in Safari; elsewhere the photo reader explains what to do instead.
  image: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif'],
  pdf: ['pdf'],
  spreadsheet: ['xlsx', 'xlsm'],
  csv: ['csv', 'tsv'],
  text: ['txt'],
  word: ['docx'],
}

const UNSUPPORTED = {
  xls: 'Older Excel files (.xls) can’t be read. Open it in Excel or Google Sheets and save it as .xlsx.',
  doc: 'Older Word files (.doc) can’t be read. Open it in Word or Google Docs and save it as .docx.',
  ppt: 'Slides can’t be read yet. Save the slide as a PDF or take a screenshot.',
  pptx: 'Slides can’t be read yet. Save the slide as a PDF or take a screenshot.',
  numbers: 'Apple Numbers files can’t be read. Export it as Excel (.xlsx) or CSV.',
  pages: 'Apple Pages files can’t be read. Export it as Word (.docx) or PDF.',
}

const extensionOf = (name) => (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase()

/**
 * What kind of file this is, or why it can't be read.
 * @returns {{ kind: 'image' | 'pdf' | 'spreadsheet' | 'csv' | 'text' | 'word' } | { error: string }}
 */
export function getFileKind(file) {
  const extension = extensionOf(file.name ?? '')
  if (UNSUPPORTED[extension]) return { error: UNSUPPORTED[extension] }
  for (const [kind, extensions] of Object.entries(EXTENSIONS)) {
    if (extensions.includes(extension)) return { kind }
  }
  if (file.type === 'application/pdf') return { kind: 'pdf' }
  if (/^image\/(png|jpeg|webp|gif|bmp|avif|heic|heif)$/.test(file.type)) return { kind: 'image' }
  return { error: 'This type of file can’t be read. Use a PDF, Excel, Word, CSV file or an image.' }
}

/**
 * Copy a chosen photo into memory before reading it. A phone can change or move
 * the original after it was chosen (the camera still saving it, a cloud photo
 * still downloading), and then the browser can't read it any more; the copy
 * stays readable, so the preview and Try again keep working.
 * @param {File} file
 * @returns {Promise<File>} the same photo, held in memory
 * @throws {PhotoError} when the photo can't be opened, with what to do instead
 */
export async function loadPhoto(file) {
  if (file.size > MAX_PHOTO_MB * 1024 * 1024) throw new PhotoError('too-big')
  let bytes
  try {
    bytes = await file.arrayBuffer()
  } catch {
    throw new PhotoError('unreadable')
  }
  if (!bytes.byteLength) throw new PhotoError('empty')
  return new File([bytes], file.name, { type: file.type, lastModified: file.lastModified })
}

function abortError() {
  return new DOMException('Reading was cancelled.', 'AbortError')
}

/** Lay out the words of a photo; keep the table only when it is a weekly timetable. */
function blocksFromRecognition({ text, words }) {
  if (words?.length) {
    const blocks = layoutBlocks(words)
    const table = blocks.find((block) => block.kind === 'table')
    if (table && readWeeklyTable(table.rows)) return blocks
  }
  return text.trim() ? [{ kind: 'text', text }] : []
}

/**
 * A photo or scanned page. A ruled table is read cell by cell, so every subject
 * stays in its own row and column; anything else is read as lines of text.
 */
async function readImage(file, onProgress) {
  const table = await recognizeTable(file, { onProgress })
  if (table && table.rows.flat().join('').replace(/\s/g, '').length >= 10) {
    return [
      table.before.trim() && { kind: 'text', text: table.before },
      { kind: 'table', rows: table.rows },
      table.after.trim() && { kind: 'text', text: table.after },
    ].filter(Boolean)
  }
  return blocksFromRecognition(await recognizeImage(file, { onProgress, withLayout: true }))
}

let pdfjsPromise = null

/** PDF.js and its worker, fetched the first time a PDF is opened. */
function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(
      ([pdfjs, worker]) => {
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default
        return pdfjs
      },
    )
    pdfjsPromise.catch(() => {
      pdfjsPromise = null
    })
  }
  return pdfjsPromise
}

/** A scanned page as an image, for text recognition. */
async function renderPage(page) {
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: Math.min(4, SCAN_WIDTH / base.width) })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  await page.render({ canvas, viewport }).promise
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The page couldn’t be drawn.'))), 'image/png'),
  )
}

async function readPdf(bytes, onProgress, signal) {
  onProgress?.({ stage: 'loading', progress: 0 })
  const pdfjs = await loadPdfJs()
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false })
  const abort = () => task.destroy()
  signal?.addEventListener('abort', abort)
  try {
    let pdf
    try {
      pdf = await task.promise
    } catch (error) {
      if (signal?.aborted) throw abortError()
      if (error?.name === 'PasswordException') {
        throw new Error('This PDF is password-protected. Remove the password and try again.', { cause: error })
      }
      throw new Error('This PDF couldn’t be opened. It may be damaged.', { cause: error })
    }
    const pageCount = Math.min(pdf.numPages, MAX_PDF_PAGES)
    const blocks = []
    for (let number = 1; number <= pageCount; number += 1) {
      if (signal?.aborted) throw abortError()
      const page = await pdf.getPage(number)
      const content = await page.getTextContent()
      const runs = content.items
        .filter((item) => typeof item.str === 'string')
        .map((item) => ({
          str: item.str,
          x: item.transform[4],
          y: item.transform[5],
          width: item.width,
          height: item.height || Math.hypot(item.transform[2], item.transform[3]),
        }))
      const share = (fraction) => (number - 1 + fraction) / pageCount
      if (runs.map((run) => run.str).join('').replace(/\s/g, '').length >= 10) {
        blocks.push(...layoutBlocks(runs))
      } else {
        // No text layer: a scanned page. Read it like a photo.
        const image = await renderPage(page)
        if (signal?.aborted) throw abortError()
        blocks.push(...(await readImage(image, (update) => onProgress?.({ stage: update.stage, progress: share(update.progress) }))))
      }
      page.cleanup()
      onProgress?.({ stage: 'reading', progress: share(1) })
    }
    return { blocks, note: pdf.numPages > MAX_PDF_PAGES ? `Only the first ${MAX_PDF_PAGES} pages were read.` : '' }
  } finally {
    signal?.removeEventListener('abort', abort)
    task.destroy()
  }
}

/** Plain text of the blocks, for "Show what we read". */
export function blocksToText(blocks) {
  return blocks
    .map((block) => (block.kind === 'text' ? block.text.trim() : block.rows.map((row) => row.map((cell) => cell.replace(/\s+/g, ' ').trim()).join(' | ')).join('\n')))
    .filter(Boolean)
    .join('\n\n')
}

/**
 * Read a photo or file.
 * @param {File} file
 * @param {{ onProgress?: (update: { stage: 'loading' | 'reading', progress: number }) => void, signal?: AbortSignal }} options
 * @returns {Promise<{ kind: string, blocks: object[], text: string, note: string }>}
 */
export async function readDocument(file, { onProgress, signal } = {}) {
  const type = getFileKind(file)
  if (type.error) throw new Error(type.error)
  if (type.kind === 'image' && file.size > MAX_PHOTO_MB * 1024 * 1024) throw new PhotoError('too-big')
  if (type.kind !== 'image' && file.size > MAX_FILE_BYTES) throw new Error('That file is over 20 MB. Try a smaller file or a screenshot of the part you need.')

  let blocks
  let note = ''
  if (type.kind === 'image') {
    blocks = await readImage(file, onProgress)
  } else {
    onProgress?.({ stage: 'reading', progress: 0 })
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (type.kind === 'pdf') ({ blocks, note } = await readPdf(bytes, onProgress, signal))
    else if (type.kind === 'spreadsheet') blocks = (await readXlsx(bytes)).map((sheet) => ({ kind: 'table', rows: sheet.rows }))
    else if (type.kind === 'word') blocks = await readDocx(bytes)
    else {
      const text = new TextDecoder().decode(bytes)
      blocks = type.kind === 'csv' ? [{ kind: 'table', rows: parseCsv(text) }] : [{ kind: 'text', text }]
    }
    onProgress?.({ stage: 'reading', progress: 1 })
  }
  if (signal?.aborted) throw abortError()
  return { kind: type.kind, blocks, text: blocksToText(blocks), note }
}

/** Stop text recognition in progress (PDF reading stops through the AbortSignal). */
export function cancelReading() {
  return cancelRecognition()
}
