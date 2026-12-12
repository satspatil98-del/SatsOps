/**
 * Erase the ruled lines of a table from an image before text recognition.
 * Table borders confuse OCR (it can skip a whole row next to one), while no
 * letter has a dark stroke anywhere near this long.
 */

const DARK = 160

/**
 * Paint long dark horizontal and vertical runs white, in place.
 * @param {Uint8ClampedArray} pixels RGBA, as from CanvasRenderingContext2D.getImageData
 * @param {number} width
 * @param {number} height
 * @returns {number} how many pixels were erased
 */
export function removeRuledLines(pixels, width, height) {
  const isDark = new Uint8Array(width * height)
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4
    const luminance = 0.299 * pixels[offset] + 0.587 * pixels[offset + 1] + 0.114 * pixels[offset + 2]
    isDark[index] = luminance < DARK ? 1 : 0
  }

  const erase = new Uint8Array(width * height)
  const minimumWidth = Math.max(40, Math.floor(width / 12))
  const minimumHeight = Math.max(40, Math.floor(height / 12))
  for (let y = 0; y < height; y += 1) {
    let start = -1
    for (let x = 0; x <= width; x += 1) {
      const dark = x < width && isDark[y * width + x]
      if (dark && start === -1) start = x
      if (!dark && start !== -1) {
        if (x - start >= minimumWidth) for (let run = start; run < x; run += 1) erase[y * width + run] = 1
        start = -1
      }
    }
  }
  for (let x = 0; x < width; x += 1) {
    let start = -1
    for (let y = 0; y <= height; y += 1) {
      const dark = y < height && isDark[y * width + x]
      if (dark && start === -1) start = y
      if (!dark && start !== -1) {
        if (y - start >= minimumHeight) for (let run = start; run < y; run += 1) erase[run * width + x] = 1
        start = -1
      }
    }
  }

  let erased = 0
  for (let index = 0; index < width * height; index += 1) {
    if (!erase[index]) continue
    const offset = index * 4
    pixels[offset] = 255
    pixels[offset + 1] = 255
    pixels[offset + 2] = 255
    erased += 1
  }
  return erased
}
