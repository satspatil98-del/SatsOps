/**
 * Get a photo's pixels ready for reading: find the ink even under a shadow,
 * work out how far the page is tilted, and even out uneven lighting.
 * Pure functions on plain arrays, so they run in the browser and in tests.
 */

/** Luminance (0–255) of each RGBA pixel. Transparent pixels count as white paper. */
export function toLuminance(pixels, width, height) {
  const luminance = new Uint8ClampedArray(width * height)
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4
    luminance[index] = pixels[offset + 3] < 128 ? 255 : 0.299 * pixels[offset] + 0.587 * pixels[offset + 1] + 0.114 * pixels[offset + 2]
  }
  return luminance
}

/** How far around each pixel to look when judging the paper's brightness. */
export function backgroundRadius(width, height) {
  return Math.max(8, Math.round(Math.min(width, height) / 24))
}

/**
 * The mean brightness of the square around each pixel (an integral image keeps
 * this fast for any radius).
 * @returns {Uint8ClampedArray}
 */
export function localMeans(luminance, width, height, radius = backgroundRadius(width, height)) {
  const stride = width + 1
  const integral = new Uint32Array(stride * (height + 1))
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0
    for (let x = 0; x < width; x += 1) {
      rowSum += luminance[y * width + x]
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + rowSum
    }
  }
  const means = new Uint8ClampedArray(width * height)
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - radius)
    const y1 = Math.min(height, y + radius + 1)
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - radius)
      const x1 = Math.min(width, x + radius + 1)
      const sum = integral[y1 * stride + x1] - integral[y0 * stride + x1] - integral[y1 * stride + x0] + integral[y0 * stride + x0]
      means[y * width + x] = sum / ((x1 - x0) * (y1 - y0))
    }
  }
  return means
}

/** Ink is this much darker than the paper around it. */
const INK_CONTRAST = 0.85
/** Darker than this is ink wherever it is. */
const ALWAYS_INK = 70

/**
 * Ink mask: 1 where a pixel is clearly darker than the paper around it, so a
 * shadow across the page doesn't turn the paper into ink.
 * @returns {Uint8Array}
 */
export function toInkMask(luminance, means, width, height) {
  const mask = new Uint8Array(width * height)
  for (let index = 0; index < width * height; index += 1) {
    const value = luminance[index]
    mask[index] = value < ALWAYS_INK || (value < means[index] * INK_CONTRAST && value < 230) ? 1 : 0
  }
  return mask
}

/**
 * How many degrees the lines of the page are tilted (positive: they run
 * downhill to the right). Tries each angle and keeps the one where the ink
 * lines up into the sharpest rows.
 */
export function estimateSkew(mask, width, height, maximumDegrees = 6) {
  const step = Math.max(1, Math.round(Math.sqrt((width * height) / 1_000_000)))
  const xs = []
  const ys = []
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (mask[y * width + x]) {
        xs.push(x)
        ys.push(y)
      }
    }
  }
  if (xs.length < 200) return 0

  // Rows are counted at the spacing the pixels were sampled at, or a level page would win unfairly.
  const sharpness = (degrees) => {
    const slope = Math.tan((degrees * Math.PI) / 180)
    const offset = Math.ceil((Math.abs(slope) * width) / step) + 1
    const rows = new Float64Array(Math.ceil(height / step) + offset * 2 + 1)
    for (let index = 0; index < xs.length; index += 1) rows[Math.round((ys[index] - xs[index] * slope) / step) + offset] += 1
    let total = 0
    for (const count of rows) total += count * count
    return total
  }
  let best = 0
  let bestScore = sharpness(0)
  const tryAngle = (degrees) => {
    const score = sharpness(degrees)
    if (score > bestScore) {
      best = degrees
      bestScore = score
    }
  }
  for (let degrees = -maximumDegrees; degrees <= maximumDegrees; degrees += 0.5) tryAngle(degrees)
  const coarse = best
  for (let degrees = coarse - 0.4; degrees <= coarse + 0.4; degrees += 0.1) tryAngle(Math.round(degrees * 10) / 10)
  return best
}

/**
 * Even out the lighting, in place: paper becomes white and ink keeps its
 * darkness relative to the paper around it, so text under a shadow reads like
 * text in the light.
 */
export function flattenShading(pixels, luminance, means, width, height) {
  for (let index = 0; index < width * height; index += 1) {
    // Scale against the paper nearby, keeping the soft edges of letters.
    const value = Math.min(255, (luminance[index] * 255) / Math.max(1, means[index]))
    const offset = index * 4
    pixels[offset] = value
    pixels[offset + 1] = value
    pixels[offset + 2] = value
    pixels[offset + 3] = 255
  }
}

/** What stands out from the page differs from it by at least this much. */
const STANDS_OUT = 60

/**
 * Whether the page is light text on a dark background (a dark-mode screenshot,
 * a blackboard). The background is the most common brightness; the text is
 * what stands out from it. A dim photo of paper is dark too, but its text is
 * darker still, so it is left alone.
 */
export function isLightOnDark(luminance) {
  const histogram = new Uint32Array(256)
  for (const value of luminance) histogram[value] += 1
  let seen = 0
  let background = 0
  while (background < 255 && seen + histogram[background] <= luminance.length / 2) {
    seen += histogram[background]
    background += 1
  }
  if (background >= 128) return false
  let lighter = 0
  let darker = 0
  for (let value = 0; value < 256; value += 1) {
    if (value > background + STANDS_OUT) lighter += histogram[value]
    else if (value < background - STANDS_OUT) darker += histogram[value]
  }
  return lighter >= luminance.length * 0.002 && lighter > darker * 2
}

/** Swap light and dark, in place (RGBA; transparency is kept). */
export function invertPixels(pixels) {
  for (let offset = 0; offset < pixels.length; offset += 4) {
    pixels[offset] = 255 - pixels[offset]
    pixels[offset + 1] = 255 - pixels[offset + 1]
    pixels[offset + 2] = 255 - pixels[offset + 2]
  }
}

/**
 * The usual height of a line of text, in pixels: the median height of the
 * bands of pixel rows that have ink in them. 0 when there is no text to go by.
 * A row needs a little ink across the page, so specks of noise don't count.
 */
export function textLineHeight(mask, width, height) {
  const minimumInk = Math.max(2, Math.round(width * 0.004))
  const heights = []
  let start = -1
  for (let y = 0; y <= height; y += 1) {
    let ink = 0
    if (y < height) {
      const row = y * width
      for (let x = 0; x < width && ink < minimumInk; x += 1) ink += mask[row + x]
    }
    const hasInk = ink >= minimumInk
    if (hasInk && start === -1) start = y
    if (!hasInk && start !== -1) {
      const lineHeight = y - start
      if (lineHeight >= 4 && lineHeight <= height / 8) heights.push(lineHeight)
      start = -1
    }
  }
  if (heights.length < 3) return 0
  heights.sort((a, b) => a - b)
  return heights[Math.floor(heights.length / 2)]
}
