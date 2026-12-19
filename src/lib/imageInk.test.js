import { describe, expect, it } from 'vitest'
import {
  estimateSkew,
  flattenShading,
  invertPixels,
  isLightOnDark,
  localMeans,
  textLineHeight,
  toInkMask,
  toLuminance,
} from './imageInk.js'

/** An RGBA image from a function of (x, y) → grey level. */
function image(width, height, greyAt) {
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      const grey = greyAt(x, y)
      pixels.set([grey, grey, grey, 255], offset)
    }
  }
  return pixels
}

describe('toLuminance', () => {
  it('weighs the colours and treats transparent pixels as paper', () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 255, 10, 10, 10, 0])
    expect([...toLuminance(pixels, 2, 1)]).toEqual([76, 255])
  })
})

describe('localMeans and toInkMask', () => {
  // Paper darkened by a shadow on the left (grey 140) and in the light on the
  // right (250), with a stroke of ink 40% darker than the paper every 10 pixels.
  const width = 200
  const height = 40
  const paperAt = (x) => 140 + (110 * x) / (width - 1)
  const isStroke = (x) => x % 10 === 5
  const pixels = image(width, height, (x) => (isStroke(x) ? paperAt(x) * 0.6 : paperAt(x)))
  const luminance = toLuminance(pixels, width, height)
  const means = localMeans(luminance, width, height, 8)

  it('averages the square around each pixel', () => {
    const flat = toLuminance(image(20, 20, () => 200), 20, 20)
    expect([...localMeans(flat, 20, 20, 3)].every((value) => value === 200)).toBe(true)
  })

  it('finds the ink under a shadow without turning the paper into ink', () => {
    const mask = toInkMask(luminance, means, width, height)
    const row = 20 * width
    for (let x = 10; x < width - 10; x += 1) expect(mask[row + x]).toBe(isStroke(x) ? 1 : 0)
  })

  it('evens out the lighting: paper turns white, ink stays dark', () => {
    const copy = new Uint8ClampedArray(pixels)
    flattenShading(copy, luminance, means, width, height)
    const grey = (x) => copy[(20 * width + x) * 4]
    expect(grey(12)).toBeGreaterThan(240) // paper in the shadow
    expect(grey(190)).toBeGreaterThan(240) // paper in the light
    expect(grey(15)).toBeLessThan(170) // ink in the shadow
    expect(grey(195)).toBeLessThan(170) // ink in the light
  })
})

describe('estimateSkew', () => {
  const width = 400
  const height = 300
  /** Ruled lines every 30 pixels, tilted by `degrees` (positive: downhill to the right). */
  function ruled(degrees) {
    const mask = new Uint8Array(width * height)
    const slope = Math.tan((degrees * Math.PI) / 180)
    for (let start = 20; start < height - 20; start += 30) {
      for (let x = 0; x < width; x += 1) {
        const y = Math.round(start + x * slope)
        if (y >= 0 && y < height) mask[y * width + x] = 1
      }
    }
    return mask
  }

  it('measures how far the lines are tilted', () => {
    expect(estimateSkew(ruled(0), width, height)).toBeCloseTo(0, 5)
    expect(Math.abs(estimateSkew(ruled(2), width, height) - 2)).toBeLessThanOrEqual(0.15)
    expect(Math.abs(estimateSkew(ruled(-1.3), width, height) + 1.3)).toBeLessThanOrEqual(0.15)
  })

  it('leaves a nearly blank page alone', () => {
    expect(estimateSkew(new Uint8Array(width * height), width, height)).toBe(0)
  })
})

describe('estimateSkew on a large page', () => {
  it('is not biased towards level when it samples every other pixel', () => {
    const width = 1400
    const height = 1600
    const mask = new Uint8Array(width * height)
    const slope = Math.tan((-1.1 * Math.PI) / 180)
    for (let start = 60; start < height - 60; start += 37) {
      for (let x = 0; x < width; x += 1) {
        const y = Math.round(start + x * slope)
        if (y >= 0 && y < height) mask[y * width + x] = 1
      }
    }
    expect(Math.abs(estimateSkew(mask, width, height) + 1.1)).toBeLessThanOrEqual(0.15)
  })
})

describe('isLightOnDark', () => {
  const width = 120
  const height = 60
  // Lines of "text" (strokes every 4 pixels, 8 pixels tall) on a plain background.
  const isText = (x, y) => y % 15 < 8 && x % 4 === 1
  const page = (background, text) => toLuminance(image(width, height, (x, y) => (isText(x, y) ? text : background)), width, height)

  it('spots light text on a dark background, as in a dark-mode screenshot', () => {
    expect(isLightOnDark(page(8, 235))).toBe(true)
    expect(isLightOnDark(page(40, 200))).toBe(true)
  })

  it('leaves dark text on paper alone, even in a dim photo', () => {
    expect(isLightOnDark(page(250, 20))).toBe(false)
    expect(isLightOnDark(page(95, 25))).toBe(false)
  })

  it('leaves a dark page with nothing on it alone', () => {
    expect(isLightOnDark(page(10, 10))).toBe(false)
  })
})

describe('invertPixels', () => {
  it('swaps light and dark and keeps transparency', () => {
    const pixels = new Uint8ClampedArray([0, 100, 255, 255, 20, 20, 20, 0])
    invertPixels(pixels)
    expect([...pixels]).toEqual([255, 155, 0, 255, 235, 235, 235, 0])
  })
})

describe('textLineHeight', () => {
  const width = 200
  const height = 120
  const mask = (isInk) => {
    const values = new Uint8Array(width * height)
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) values[y * width + x] = isInk(x, y) ? 1 : 0
    return values
  }

  it('measures the usual height of a line of text', () => {
    // Six lines 12 pixels tall, 8 pixels apart, one of them a short heading 6 pixels tall.
    const lines = mask((x, y) => x % 3 === 0 && (y < 6 || (y >= 20 && y % 20 < 12)))
    expect(textLineHeight(lines, width, height)).toBe(12)
  })

  it('ignores specks of noise and says 0 when there is no text', () => {
    expect(textLineHeight(mask((x, y) => x === 7 && y % 10 === 0), width, height)).toBe(0)
    expect(textLineHeight(mask(() => false), width, height)).toBe(0)
  })
})
