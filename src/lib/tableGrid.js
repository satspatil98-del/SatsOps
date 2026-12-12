/**
 * Find the ruled grid of a table in an image, so each cell can be read on its
 * own. Reading a whole page at once mixes up the cells of a table: a subject
 * that wraps onto two lines joins the row below, and neighbouring columns run
 * together. With the grid, every word lands in the right cell.
 *
 * Everything here works on an ink mask (lib/imageInk.js): one byte per pixel,
 * 1 for ink and 0 for paper, row by row (`mask[y * width + x]`).
 */

/** Breaks this short (in pixels) in a ruled line are ignored: scans and JPEGs fray lines. */
const LINE_GAP = 3
/** A vertical border must be ink over this share of its row's height. */
const BORDER_COVER = 0.85

/** Long horizontal ink runs, one entry per pixel row. */
function horizontalRuns(mask, width, height, minimumLength) {
  const runs = []
  for (let y = 0; y < height; y += 1) {
    const row = y * width
    let start = -1
    let lastInk = -1
    for (let x = 0; x <= width; x += 1) {
      const isInk = x < width && mask[row + x] === 1
      if (isInk) {
        if (start === -1) start = x
        lastInk = x
      } else if (start !== -1 && (x === width || x - lastInk > LINE_GAP)) {
        if (lastInk - start + 1 >= minimumLength) runs.push({ y, x0: start, x1: lastInk })
        start = -1
      }
    }
  }
  return runs
}

const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))

/**
 * Horizontal ruled lines: runs on neighbouring pixel rows that overlap become
 * one line (a 2px border, or a line drawn slightly askew).
 * @returns {Array<{ y0: number, y1: number, x0: number, x1: number }>}
 */
export function findHorizontalLines(mask, width, height) {
  const minimumLength = Math.max(40, Math.round(width * 0.2))
  const lines = []
  for (const run of horizontalRuns(mask, width, height, minimumLength)) {
    const line = lines.find(
      (candidate) => run.y - candidate.y1 <= 2 && overlap(candidate.x0, candidate.x1, run.x0, run.x1) > (run.x1 - run.x0) * 0.5,
    )
    if (line) {
      line.y1 = run.y
      line.x0 = Math.min(line.x0, run.x0)
      line.x1 = Math.max(line.x1, run.x1)
    } else lines.push({ y0: run.y, y1: run.y, x0: run.x0, x1: run.x1 })
  }
  // A ruled line is thin; a thick band is a dark title bar or a coloured strip.
  const maximumThickness = Math.max(6, Math.round(height * 0.006))
  return lines.filter((line) => line.y1 - line.y0 + 1 <= maximumThickness).sort((a, b) => a.y0 - b.y0)
}

/**
 * The lines that make up one table: the longest stack of lines that span about
 * the same width. A lone underline or a divider above the table is left out.
 */
function pickTableLines(lines) {
  const groups = []
  for (const line of lines) {
    const group = groups.find((candidate) => {
      const shorter = Math.min(candidate.x1 - candidate.x0, line.x1 - line.x0)
      return overlap(candidate.x0, candidate.x1, line.x0, line.x1) >= shorter * 0.8 && Math.abs(line.x1 - line.x0 - (candidate.x1 - candidate.x0)) <= (candidate.x1 - candidate.x0) * 0.5
    })
    if (group) {
      group.lines.push(line)
      group.x0 = Math.min(group.x0, line.x0)
      group.x1 = Math.max(group.x1, line.x1)
    } else groups.push({ lines: [line], x0: line.x0, x1: line.x1 })
  }
  return groups.sort((a, b) => b.lines.length - a.lines.length)[0] ?? null
}

/** x positions (centres) of vertical borders that run the full height of one row band. */
function bordersInBand(mask, width, x0, x1, top, bottom) {
  const height = bottom - top + 1
  const borders = []
  let start = -1
  for (let x = x0; x <= x1 + 1; x += 1) {
    let ink = 0
    if (x <= x1) {
      for (let y = top; y <= bottom; y += 1) {
        const row = y * width
        // Allow a pixel of drift either side, for lines drawn slightly askew.
        if (mask[row + x] || (x > 0 && mask[row + x - 1]) || (x < width - 1 && mask[row + x + 1])) ink += 1
      }
    }
    const isBorder = x <= x1 && ink >= height * BORDER_COVER
    if (isBorder && start === -1) start = x
    if (!isBorder && start !== -1) {
      borders.push(Math.round((start + x - 1) / 2))
      start = -1
    }
  }
  return borders
}

/** Group nearby numbers; returns each group's mean, sorted. */
function cluster(values, tolerance) {
  const groups = []
  for (const value of [...values].sort((a, b) => a - b)) {
    const group = groups.at(-1)
    if (group && value - group.at(-1) <= tolerance) group.push(value)
    else groups.push([value])
  }
  return groups.map((group) => Math.round(group.reduce((total, value) => total + value, 0) / group.length))
}

/**
 * The grid of the main ruled table in an image, or null when there is none.
 * Cells are listed row by row, left to right. A cell merged across columns has a
 * `columnSpan` above 1. A table cut off at the image's edge (a cropped photo)
 * still gets its outer columns: the ruled lines show how wide it is.
 * @returns {{ box: { x0, y0, x1, y1 }, rowCount: number, columnCount: number,
 *   cells: Array<{ row: number, column: number, columnSpan: number, box: { x0, y0, x1, y1 } }> } | null}
 */
export function findTableGrid(mask, width, height) {
  const table = pickTableLines(findHorizontalLines(mask, width, height))
  if (!table || table.lines.length < 3) return null

  const bands = []
  table.lines.forEach((line, index) => {
    const next = table.lines[index + 1]
    if (!next) return
    const top = line.y1 + 1
    const bottom = next.y0 - 1
    if (bottom - top < 4) return // a double rule, not a row
    const found = bordersInBand(mask, width, table.x0, table.x1, top, bottom)
    // A cropped table has no outer border: its ruled lines still show where it ends.
    const edge = Math.max(3, Math.round(width * 0.01))
    if (!found.length || found[0] - table.x0 > edge) found.unshift(table.x0)
    if (table.x1 - found.at(-1) > edge) found.push(table.x1)
    bands.push({ top, bottom, borders: found })
  })

  // A grid has inner borders in most rows; lines alone could be a ruled list or notepaper.
  const withInnerBorders = bands.filter((band) => band.borders.length >= 3).length
  if (bands.length < 2 || withInnerBorders < Math.max(2, bands.length * 0.5)) return null

  const tolerance = Math.max(4, Math.round(width * 0.012))
  const edges = cluster(
    bands.flatMap((band) => band.borders),
    tolerance,
  )
  const nearestEdge = (x) => edges.reduce((best, edge, index) => (Math.abs(edge - x) < Math.abs(edges[best] - x) ? index : best), 0)

  const cells = []
  bands.forEach((band, row) => {
    for (let index = 0; index < band.borders.length - 1; index += 1) {
      const left = band.borders[index]
      const right = band.borders[index + 1]
      const column = nearestEdge(left)
      const columnSpan = Math.max(1, nearestEdge(right) - column)
      cells.push({ row, column, columnSpan, box: { x0: left, y0: band.top, x1: right, y1: band.bottom } })
    }
  })

  return {
    box: { x0: table.x0, y0: table.lines[0].y0, x1: table.x1, y1: table.lines.at(-1).y1 },
    rowCount: bands.length,
    columnCount: edges.length - 1,
    cells,
  }
}

/**
 * Where the ink is inside a box, ignoring the box's own border, and the height
 * of each line of text in it.
 * @returns {{ box: { x0, y0, x1, y1 }, lineHeights: number[] } | null} null when the box is blank
 */
export function findInk(mask, width, box, inset = 3) {
  const x0 = box.x0 + inset
  const x1 = box.x1 - inset
  const y0 = box.y0 + inset
  const y1 = box.y1 - inset
  if (x1 <= x0 || y1 <= y0) return null

  let minX = Infinity
  let maxX = -Infinity
  const rowHasInk = []
  for (let y = y0; y <= y1; y += 1) {
    const row = y * width
    let has = false
    for (let x = x0; x <= x1; x += 1) {
      if (mask[row + x]) {
        has = true
        if (x < minX) minX = x
        if (x > maxX) maxX = x
      }
    }
    rowHasInk.push(has)
  }
  if (minX === Infinity) return null

  const lineHeights = []
  let start = -1
  rowHasInk.forEach((has, index) => {
    if (has && start === -1) start = index
    if ((!has || index === rowHasInk.length - 1) && start !== -1) {
      lineHeights.push((has ? index + 1 : index) - start)
      start = -1
    }
  })
  const first = rowHasInk.indexOf(true)
  const last = rowHasInk.lastIndexOf(true)
  return { box: { x0: minX, y0: y0 + first, x1: maxX, y1: y0 + last }, lineHeights }
}

/** The middle value. */
export function median(values) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/**
 * Whether the ink in a cell is only a rule drawn to mean "nothing here"
 * ("------", "—"): much flatter than a line of text.
 */
export function isOnlyRule(ink, textHeight) {
  if (!ink) return true
  const inkHeight = ink.box.y1 - ink.box.y0 + 1
  return inkHeight <= Math.max(3, textHeight * 0.35)
}
