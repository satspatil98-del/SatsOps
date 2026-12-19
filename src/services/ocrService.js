/**
 * Text recognition (OCR) for Smart Capture, running entirely in the browser.
 * tesseract.js is loaded on demand so it isn't part of the main bundle, and its
 * engine + English model are self-hosted under /ocr (see scripts/copy-ocr-assets.mjs).
 */

import { diagnosePhoto, PhotoError } from '../lib/photoFile.js'
import { removeRuledLines } from '../lib/ruledLines.js'
import {
  estimateSkew,
  flattenShading,
  invertPixels,
  isLightOnDark,
  localMeans,
  textLineHeight,
  toInkMask,
  toLuminance,
} from '../lib/imageInk.js'
import { findInk, findTableGrid, isOnlyRule, median } from '../lib/tableGrid.js'

const MAX_SIDE = 2400
const SMALL_SIDE = 1200
/** Small text is enlarged up to this many times, and the page to at most this many pixels. */
const MAX_TEXT_SCALE = 3
const MAX_PAGE_PIXELS = 8_000_000

let workerPromise = null
let reportProgress = null

const assetUrl = (path) => new URL(`${import.meta.env.BASE_URL}ocr/${path}`, window.location.href).href

/** Line height (in pixels) that text recognition reads best. */
const TARGET_LINE = 40

const STAGE_RANGES = {
  'loading tesseract core': [0, 0.15],
  'initializing tesseract': [0.15, 0.2],
  'loading language traineddata': [0.2, 0.4],
  'initializing api': [0.4, 0.45],
  'recognizing text': [0.45, 1],
}

function handleLog({ status, progress }) {
  const range = STAGE_RANGES[status]
  if (!range || !reportProgress) return
  const [from, to] = range
  reportProgress({
    stage: status === 'recognizing text' ? 'reading' : 'loading',
    progress: from + (to - from) * (progress ?? 0),
  })
}

async function getWorker() {
  if (!workerPromise) {
    workerPromise = import('tesseract.js').then(({ createWorker, OEM }) =>
      createWorker('eng', OEM.LSTM_ONLY, {
        workerPath: assetUrl('worker.min.js'),
        corePath: assetUrl(''),
        langPath: assetUrl('lang'),
        gzip: true,
        logger: handleLog,
      }),
    )
    workerPromise.catch(() => {
      workerPromise = null
    })
  }
  return workerPromise
}

/**
 * Decode a photo, turned the right way up. When createImageBitmap refuses it, an
 * <img> often still opens it (a partly saved JPEG, for one). When neither can,
 * the photo's own bytes say why, so the user is told what to do.
 * @returns {Promise<{ image: ImageBitmap | HTMLImageElement, width: number, height: number, release: () => void }>}
 */
async function openImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return { image: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close?.() }
    } catch {
      // Try an <img> below.
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('The picture has no size.')
    return { image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url) }
  } catch {
    URL.revokeObjectURL(url)
  }
  let head
  try {
    head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer())
  } catch {
    throw new PhotoError('unreadable')
  }
  throw diagnosePhoto(head)
}

/**
 * The image on a canvas, scaled by `scale` and turned by `degrees` (clockwise)
 * about its centre. Transparency and the corners a turn uncovers are filled
 * with `background`.
 */
function drawOnCanvas(photo, scale, degrees = 0, background = '#fff') {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(photo.width * scale))
  canvas.height = Math.max(1, Math.round(photo.height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.fillStyle = background
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  if (degrees) {
    context.translate(canvas.width / 2, canvas.height / 2)
    context.rotate((degrees * Math.PI) / 180)
    context.translate(-canvas.width / 2, -canvas.height / 2)
  }
  context.drawImage(photo.image, 0, 0, canvas.width, canvas.height)
  context.setTransform(1, 0, 0, 1, 0, 0)
  return { canvas, context }
}

/**
 * The photo drawn as dark text on a light page. Light text on a dark background
 * (a dark-mode screenshot) is turned round, because every later step looks for
 * dark ink: erasing table borders would otherwise paint over the background
 * between the letters. Pass `isDark` to reuse an earlier decision.
 */
function drawPage(photo, scale, degrees = 0, isDark = null) {
  // A dark page's corners are filled black, so they turn white with the rest of it.
  const drawn = drawOnCanvas(photo, scale, degrees, isDark ? '#000' : '#fff')
  const { canvas, context } = drawn
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
  const dark = isDark ?? isLightOnDark(toLuminance(pixels.data, canvas.width, canvas.height))
  if (dark) {
    invertPixels(pixels.data)
    context.putImageData(pixels, 0, 0)
  }
  return { ...drawn, pixels, isDark: dark }
}

/** How many times larger to draw a page so its text is a comfortable size for OCR. */
function textScale(pixels, width, height) {
  const luminance = toLuminance(pixels.data, width, height)
  const lineHeight = textLineHeight(toInkMask(luminance, localMeans(luminance, width, height), width, height), width, height)
  if (!lineHeight) return 1
  const wanted = Math.min(MAX_TEXT_SCALE, TARGET_LINE / lineHeight)
  const roomFor = Math.sqrt(MAX_PAGE_PIXELS / (width * height))
  return Math.max(1, Math.min(wanted, roomFor))
}

/**
 * Get the image ready for OCR: dark text on a light page, at a size where the
 * text reads well (small text, as in a phone screenshot saved smaller, is
 * enlarged; huge photos are shrunk), with table borders erased.
 */
async function prepareImage(file) {
  const photo = await openImage(file)
  const longest = Math.max(photo.width, photo.height)
  const scale = longest > MAX_SIDE ? MAX_SIDE / longest : longest < SMALL_SIDE ? 2 : 1
  let page = drawPage(photo, scale)
  const enlarge = textScale(page.pixels, page.canvas.width, page.canvas.height)
  if (enlarge >= 1.5) page = drawPage(photo, scale * enlarge, 0, page.isDark)
  photo.release()
  const { canvas, context, pixels } = page
  // Table borders make OCR skip whole rows; erase them first.
  if (removeRuledLines(pixels.data, canvas.width, canvas.height) > 0) context.putImageData(pixels, 0, 0)
  return canvas
}

/**
 * Words with their positions, in the run shape lib/pdfLayout.js expects. Image y
 * grows downwards, so it is negated; each word takes its line's baseline and height
 * so words on one line stay level.
 */
function toRuns(blocks) {
  const runs = []
  for (const block of blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        const height = Math.max(1, line.rowAttributes?.rowHeight || line.bbox.y1 - line.bbox.y0)
        const baseline = line.baseline ? (line.baseline.y0 + line.baseline.y1) / 2 : line.bbox.y1
        for (const word of line.words ?? []) {
          // Skip low-confidence guesses and leftover border marks ("|", "~~"), but keep dashes.
          if (!word.text?.trim() || word.confidence < 30 || /^[^\p{L}\p{N}–—-]+$/u.test(word.text)) continue
          runs.push({ str: word.text, x: word.bbox.x0, y: -baseline, width: word.bbox.x1 - word.bbox.x0, height })
        }
      }
    }
  }
  return runs
}

/**
 * Read the text in an image.
 * @param {File | Blob} file
 * @param {{ onProgress?: ({ stage: 'loading' | 'reading', progress: number }) => void, withLayout?: boolean }} options
 *   withLayout also returns each word's position (`words`), so tables can be rebuilt.
 * @returns {Promise<{ text: string, confidence: number, words?: object[] }>}
 */
export async function recognizeImage(file, { onProgress, withLayout = false } = {}) {
  reportProgress = onProgress ?? null
  try {
    onProgress?.({ stage: 'loading', progress: 0 })
    const [worker, image] = await Promise.all([getWorker(), prepareImage(file)])
    const { data } = await worker.recognize(image, {}, { text: true, blocks: withLayout })
    onProgress?.({ stage: 'reading', progress: 1 })
    const result = { text: data.text ?? '', confidence: data.confidence ?? 0 }
    return withLayout ? { ...result, words: toRuns(data.blocks) } : result
  } finally {
    reportProgress = null
  }
}

const MAX_TABLE_SCALE = 4
const MAX_SHEET_SIDE = 16000
const SHEET_MARGIN = 24
/** Words that are only leftover border marks. */
const BORDER_MARKS = /^[|¦!~_=]+$/

/**
 * One line of text from recognised words. Unlike a whole page, a cut-out cell
 * holds only real text, so even a low-confidence word ("POLICY#") is kept.
 */
function lineText(line) {
  return (line.words ?? [])
    .filter((word) => word.text?.trim() && !BORDER_MARKS.test(word.text.trim()))
    .map((word) => word.text.trim())
    .join(' ')
}

/**
 * Read a photo of a ruled table cell by cell. Each cell's text is cut out,
 * scaled to a size OCR reads well and stacked on one tall sheet with space in
 * between, so one recognition pass reads every cell and no text can run into a
 * neighbouring cell. The text above and below the table is read too.
 * @param {File | Blob} file
 * @param {{ onProgress?: ({ stage: 'loading' | 'reading', progress: number }) => void }} options
 * @returns {Promise<{ before: string, rows: string[][], after: string } | null>} null when there is no ruled table
 */
export async function recognizeTable(file, { onProgress } = {}) {
  const photo = await openImage(file)
  const longest = Math.max(photo.width, photo.height)
  const photoScale = longest > MAX_SIDE ? MAX_SIDE / longest : 1
  let { canvas, context, isDark } = drawPage(photo, photoScale)
  const { width, height } = canvas
  const look = () => {
    const pixels = context.getImageData(0, 0, width, height)
    const luminance = toLuminance(pixels.data, width, height)
    const means = localMeans(luminance, width, height)
    return { pixels, luminance, means, mask: toInkMask(luminance, means, width, height) }
  }
  let page = look()
  // A photo of a page is rarely straight: turn it level so ruled lines run along pixel rows.
  const skew = estimateSkew(page.mask, width, height)
  if (Math.abs(skew) >= 0.2) {
    ;({ canvas, context } = drawPage(photo, photoScale, -skew, isDark))
    page = look()
  }
  photo.release()
  const { pixels, mask } = page
  const grid = findTableGrid(mask, width, height)
  if (!grid) return null

  const cells = grid.cells.map((cell) => ({ ...cell, ink: findInk(mask, width, cell.box) }))
  const textHeight = median(cells.flatMap((cell) => cell.ink?.lineHeights ?? []).filter((lineHeight) => lineHeight >= 4))
  if (!textHeight) return null

  // Cells with words in them ("------" means empty), then the text above and below the table.
  const regions = cells.filter((cell) => !isOnlyRule(cell.ink, textHeight)).map((cell) => ({ cell, box: cell.ink.box, lines: [] }))
  const above = grid.box.y0 > 4 ? findInk(mask, width, { x0: 0, y0: 0, x1: width - 1, y1: grid.box.y0 - 1 }, 0) : null
  const below = grid.box.y1 < height - 5 ? findInk(mask, width, { x0: 0, y0: grid.box.y1 + 1, x1: width - 1, y1: height - 1 }, 0) : null
  if (above) regions.unshift({ place: 'before', box: above.box, lines: [] })
  if (below) regions.push({ place: 'after', box: below.box, lines: [] })

  // Even lighting, and no borders in the cut-outs.
  flattenShading(pixels.data, page.luminance, page.means, width, height)
  removeRuledLines(pixels.data, width, height)
  context.putImageData(pixels, 0, 0)

  const margin = 2
  const sizes = regions.map(({ box }) => ({
    x: Math.max(0, box.x0 - margin),
    y: Math.max(0, box.y0 - margin),
    width: Math.min(width - 1, box.x1 + margin) - Math.max(0, box.x0 - margin) + 1,
    height: Math.min(height - 1, box.y1 + margin) - Math.max(0, box.y0 - margin) + 1,
  }))
  let sheetScale = Math.min(MAX_TABLE_SCALE, Math.max(1, TARGET_LINE / textHeight))
  const gap = TARGET_LINE
  const sheetHeight = (factor) => sizes.reduce((total, size) => total + size.height * factor + gap, SHEET_MARGIN * 2)
  const widest = Math.max(...sizes.map((size) => size.width))
  sheetScale = Math.min(sheetScale, (MAX_SHEET_SIDE - SHEET_MARGIN * 2) / widest)
  while (sheetScale > 1 && sheetHeight(sheetScale) > MAX_SHEET_SIDE) sheetScale -= 0.25

  const sheet = document.createElement('canvas')
  sheet.width = Math.ceil(widest * sheetScale + SHEET_MARGIN * 2)
  sheet.height = Math.ceil(sheetHeight(sheetScale))
  const sheetContext = sheet.getContext('2d')
  sheetContext.fillStyle = '#fff'
  sheetContext.fillRect(0, 0, sheet.width, sheet.height)
  sheetContext.imageSmoothingQuality = 'high'
  let top = SHEET_MARGIN
  regions.forEach((region, index) => {
    const size = sizes[index]
    const drawnHeight = size.height * sheetScale
    sheetContext.drawImage(canvas, size.x, size.y, size.width, size.height, SHEET_MARGIN, top, size.width * sheetScale, drawnHeight)
    region.top = top - gap / 2
    region.bottom = top + drawnHeight + gap / 2
    top += drawnHeight + gap
  })

  reportProgress = onProgress ?? null
  try {
    onProgress?.({ stage: 'loading', progress: 0 })
    const worker = await getWorker()
    const { data } = await worker.recognize(sheet, {}, { blocks: true })
    onProgress?.({ stage: 'reading', progress: 1 })
    for (const block of data.blocks ?? []) {
      for (const paragraph of block.paragraphs ?? []) {
        for (const line of paragraph.lines ?? []) {
          const middle = (line.bbox.y0 + line.bbox.y1) / 2
          const region = regions.find((candidate) => middle >= candidate.top && middle < candidate.bottom)
          const text = lineText(line)
          if (region && text) region.lines.push(text)
        }
      }
    }
  } finally {
    reportProgress = null
  }

  const rows = Array.from({ length: grid.rowCount }, () => Array.from({ length: grid.columnCount }, () => ''))
  for (const region of regions) {
    if (region.cell) rows[region.cell.row][region.cell.column] = region.lines.join('\n')
  }
  const textOf = (place) => regions.find((region) => region.place === place)?.lines.join('\n') ?? ''
  return { before: textOf('before'), rows, after: textOf('after') }
}

/** Stop any recognition in progress and free the worker (e.g. when the user cancels). */
export async function cancelRecognition() {
  const pending = workerPromise
  workerPromise = null
  reportProgress = null
  if (pending) {
    try {
      const worker = await pending
      await worker.terminate()
    } catch {
      // The worker never started; nothing to stop.
    }
  }
}
