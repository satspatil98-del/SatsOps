/**
 * Copies the OCR engine files into public/ocr so text recognition is
 * self-hosted (no third-party CDN; images never leave the device).
 * Runs automatically before `npm run dev` and `npm run build`.
 */
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const target = join(root, 'public', 'ocr')

const FILES = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  // LSTM-only engine builds; tesseract.js picks the fastest one the browser supports.
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  // Compact English model (integer "best" LSTM, about 3 MB).
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'lang/eng.traineddata.gz'],
]

let copied = 0
for (const [from, to] of FILES) {
  const source = join(root, from)
  const destination = join(target, to)
  if (!existsSync(source)) {
    console.error(`[ocr-assets] Missing ${from}. Run "npm install" first.`)
    process.exit(1)
  }
  if (existsSync(destination) && statSync(destination).size === statSync(source).size) continue
  mkdirSync(dirname(destination), { recursive: true })
  copyFileSync(source, destination)
  copied += 1
}
console.log(copied ? `[ocr-assets] Copied ${copied} file(s) to public/ocr` : '[ocr-assets] Up to date')
