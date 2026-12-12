import { describe, expect, it } from 'vitest'
import { removeRuledLines } from './ruledLines.js'

/** A white RGBA image with some dark pixels. */
function image(width, height, darkPixels) {
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255)
  for (const [x, y] of darkPixels) pixels.set([20, 20, 20], (y * width + x) * 4)
  return pixels
}
const isWhite = (pixels, width, x, y) => pixels[(y * width + x) * 4] === 255

describe('removeRuledLines', () => {
  it('erases long horizontal and vertical lines and keeps short strokes', () => {
    const width = 120
    const height = 120
    const horizontal = Array.from({ length: 100 }, (_, x) => [x + 10, 30])
    const vertical = Array.from({ length: 90 }, (_, y) => [80, y + 20])
    const letter = Array.from({ length: 12 }, (_, y) => [40, y + 50]) // a short stroke, like an "l"
    const pixels = image(width, height, [...horizontal, ...vertical, ...letter])

    const erased = removeRuledLines(pixels, width, height)

    expect(erased).toBe(189) // 100 + 90, sharing one pixel
    expect(isWhite(pixels, width, 50, 30)).toBe(true)
    expect(isWhite(pixels, width, 80, 60)).toBe(true)
    expect(isWhite(pixels, width, 40, 55)).toBe(false)
  })

  it('leaves an image without lines alone', () => {
    const pixels = image(60, 60, [
      [5, 5],
      [6, 5],
      [7, 5],
    ])
    expect(removeRuledLines(pixels, 60, 60)).toBe(0)
  })
})
