/**
 * Text recognition (OCR) for Smart Capture, running entirely in the browser.
 * tesseract.js is loaded on demand so it isn't part of the main bundle, and its
 * engine + English model are self-hosted under /ocr (see scripts/copy-ocr-assets.mjs).
 */

import { removeRuledLines } from '../lib/ruledLines.js'

const MAX_SIDE = 2400
const SMALL_SIDE = 1200

let workerPromise = null
let reportProgress = null

const assetUrl = (path) => new URL(`${import.meta.env.BASE_URL}ocr/${path}`, window.location.href).href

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

/** Scale the image so text is a comfortable size for OCR (upscale small screenshots, shrink huge photos). */
async function prepareImage(file) {
  const bitmap = await createImageBitmap(file)
  const longest = Math.max(bitmap.width, bitmap.height)
  const scale = longest > MAX_SIDE ? MAX_SIDE / longest : longest < SMALL_SIDE ? 2 : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.fillStyle = '#fff' // flatten transparency onto white
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  // Table borders make OCR skip whole rows; erase them first.
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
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
