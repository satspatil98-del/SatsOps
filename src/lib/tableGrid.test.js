import { describe, expect, it } from 'vitest'
import { findHorizontalLines, findInk, findTableGrid, isOnlyRule, median } from './tableGrid.js'

const WIDTH = 300
const HEIGHT = 220

function blankMask() {
  return new Uint8Array(WIDTH * HEIGHT)
}
function fill(mask, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) mask[y * WIDTH + x] = 1
}
/** Letters as short strokes: ink, but never a long run. */
function text(mask, x0, y0, width, height = 10) {
  for (let x = x0; x < x0 + width; x += 4) fill(mask, x, y0, x + 1, y0 + height - 1)
}

/**
 * A table cut off at the left and right edges (no outer borders), three rows,
 * three columns, the last row merged across the two right columns.
 */
function tableMask() {
  const mask = blankMask()
  fill(mask, 0, 0, WIDTH - 1, 14) // a dark title bar: thick, not a ruled line
  for (const y of [30, 70, 110, 150]) fill(mask, 0, y, WIDTH - 1, y + 1)
  fill(mask, 100, 30, 100, 151)
  fill(mask, 200, 30, 200, 111)
  text(mask, 10, 45, 60)
  text(mask, 110, 40, 60)
  text(mask, 110, 54, 40) // a second line in the same cell
  text(mask, 210, 45, 50)
  text(mask, 10, 85, 60)
  fill(mask, 120, 90, 160, 91) // "------": a rule meaning "nothing here"
  text(mask, 210, 85, 50)
  text(mask, 10, 125, 60)
  text(mask, 150, 125, 80)
  fill(mask, 0, 190, 80, 190) // an underline below the table
  return mask
}

describe('findHorizontalLines', () => {
  it('finds thin ruled lines and ignores thick bands', () => {
    const lines = findHorizontalLines(tableMask(), WIDTH, HEIGHT)
    expect(lines.map((line) => line.y0)).toEqual([30, 70, 110, 150, 190])
    expect(lines[0]).toMatchObject({ y1: 31, x0: 0, x1: WIDTH - 1 })
  })
})

describe('findTableGrid', () => {
  it('finds rows, columns and merged cells of a cropped table', () => {
    const grid = findTableGrid(tableMask(), WIDTH, HEIGHT)
    expect(grid).toMatchObject({ rowCount: 3, columnCount: 3, box: { x0: 0, y0: 30, x1: WIDTH - 1, y1: 151 } })
    expect(grid.cells.map(({ row, column, columnSpan }) => [row, column, columnSpan])).toEqual([
      [0, 0, 1],
      [0, 1, 1],
      [0, 2, 1],
      [1, 0, 1],
      [1, 1, 1],
      [1, 2, 1],
      [2, 0, 1],
      [2, 1, 2],
    ])
    expect(grid.cells[1].box).toEqual({ x0: 100, y0: 32, x1: 200, y1: 69 })
  })

  it('needs inner borders: ruled lines alone are not a grid', () => {
    const mask = blankMask()
    for (const y of [30, 70, 110, 150]) fill(mask, 0, y, WIDTH - 1, y)
    text(mask, 10, 45, 100)
    expect(findTableGrid(mask, WIDTH, HEIGHT)).toBeNull()
    expect(findTableGrid(blankMask(), WIDTH, HEIGHT)).toBeNull()
  })
})

describe('findInk and isOnlyRule', () => {
  const mask = tableMask()
  const grid = findTableGrid(mask, WIDTH, HEIGHT)
  const inkOf = (index) => findInk(mask, WIDTH, grid.cells[index].box)

  it('measures the ink in a cell and each line of text', () => {
    expect(inkOf(1)).toEqual({ box: { x0: 110, y0: 40, x1: 167, y1: 63 }, lineHeights: [10, 10] })
    expect(findInk(blankMask(), WIDTH, { x0: 10, y0: 10, x1: 50, y1: 50 })).toBeNull()
  })

  it('tells a "------" cell from a cell with words', () => {
    expect(isOnlyRule(inkOf(4), 10)).toBe(true)
    expect(isOnlyRule(inkOf(3), 10)).toBe(false)
    expect(isOnlyRule(null, 10)).toBe(true)
  })

  it('takes the middle value', () => {
    expect(median([12, 3, 10])).toBe(10)
    expect(median([4, 2, 10, 12])).toBe(7)
    expect(median([])).toBe(0)
  })
})
