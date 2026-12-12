/**
 * Rebuild lines and tables from the positioned text runs PDF.js returns.
 * A run is { str, x, y, width, height } in PDF units, with y measured up
 * from the bottom of the page.
 */

/** Runs closer than this (in line heights) belong to the same cell. */
const CELL_GAP = 0.6
const TIME_LIKE = /\b\d{1,2}[:.]\d{2}\b|\b\d{1,2}\s*(?:am|pm)\b/i

/**
 * Visual lines, top to bottom, each split into cells where there is a wide gap.
 * @returns {Array<{ y: number, height: number, cells: Array<{ text: string, x0: number, x1: number }> }>}
 */
export function groupLines(runs) {
  const sorted = runs
    .filter((run) => run.str.trim())
    .map((run) => ({ ...run, height: run.height || 10 }))
    .sort((a, b) => b.y - a.y || a.x - b.x)

  const lines = []
  for (const run of sorted) {
    const line = lines.at(-1)
    if (line && Math.abs(line.y - run.y) <= Math.min(line.height, run.height) * 0.5) line.runs.push(run)
    else lines.push({ y: run.y, height: run.height, runs: [run] })
  }

  return lines.map(({ y, height, runs: lineRuns }) => {
    const cells = []
    for (const run of lineRuns.sort((a, b) => a.x - b.x)) {
      const cell = cells.at(-1)
      const gap = cell ? run.x - cell.x1 : Infinity
      // Merge with the previous run unless there is a wide gap, or the runs overlap (separate columns).
      if (cell && gap < height * CELL_GAP && gap > -height * 0.5) {
        const needsSpace = gap > height * 0.12 && !cell.text.endsWith(' ') && !run.str.startsWith(' ')
        cell.text += (needsSpace ? ' ' : '') + run.str
        cell.x1 = Math.max(cell.x1, run.x + run.width)
      } else cells.push({ text: run.str, x0: run.x, x1: run.x + run.width })
    }
    return { y, height, cells: cells.map((cell) => ({ ...cell, text: cell.text.replace(/\s+/g, ' ').trim() })) }
  })
}

/** Plain text: cells joined with " | ", with a blank line at large vertical gaps (new paragraphs). */
export function linesToText(lines) {
  return lines
    .map((line, index) => {
      const text = line.cells.map((cell) => cell.text).join(' | ')
      const previous = lines[index - 1]
      return previous && previous.y - line.y > line.height * 2 ? `\n${text}` : text
    })
    .join('\n')
}

const center = (cell) => (cell.x0 + cell.x1) / 2

/**
 * The table on a page, if any: the first line with several cells is the
 * header; other cells go to the header column above them. Rows are anchored
 * on the column that holds times (or the first column), so wrapped cell text
 * joins the right row.
 * @returns {{ rows: string[][], firstLine: number, lastLine: number } | null}
 */
export function linesToTable(lines) {
  const maxCells = Math.max(0, ...lines.map((line) => line.cells.length))
  if (maxCells < 3) return null
  const headerIndex = lines.findIndex((line) => line.cells.length >= Math.max(3, maxCells - 1))
  const header = lines[headerIndex].cells
  const body = lines.slice(headerIndex + 1)

  // Columns from the header; add one on the left if the header has no label above the first column.
  const columnCenters = header.map(center)
  const hasLeadingColumn = body.filter((line) => line.cells[0] && line.cells[0].x1 < header[0].x0).length >= 2
  if (hasLeadingColumn) {
    const leading = body.map((line) => line.cells[0]).filter((cell) => cell && cell.x1 < header[0].x0)
    columnCenters.unshift(leading.reduce((total, cell) => total + center(cell), 0) / leading.length)
  }
  const columnOf = (cell) => {
    const x = center(cell)
    let best = 0
    columnCenters.forEach((columnCenter, index) => {
      if (Math.abs(columnCenter - x) < Math.abs(columnCenters[best] - x)) best = index
    })
    return best
  }

  const placed = body.map((line) => ({ ...line, columns: line.cells.map(columnOf) }))
  const timeCounts = columnCenters.map((_, column) =>
    placed.reduce((total, line) => total + line.cells.filter((cell, index) => line.columns[index] === column && TIME_LIKE.test(cell.text)).length, 0),
  )
  const anchor = Math.max(...timeCounts) >= 2 ? timeCounts.indexOf(Math.max(...timeCounts)) : 0
  const anchorLines = placed.map((line, index) => (line.columns.includes(anchor) ? index : -1)).filter((index) => index !== -1)
  if (anchorLines.length === 0) return null

  // Each anchor line owns the lines halfway to its neighbours.
  const rows = anchorLines.map(() => columnCenters.map(() => []))
  const typicalGap = anchorLines.length > 1 ? (placed[anchorLines[0]].y - placed[anchorLines.at(-1)].y) / (anchorLines.length - 1) : placed[anchorLines[0]].height * 3
  let lastLine = headerIndex
  placed.forEach((line, index) => {
    let band = 0
    anchorLines.forEach((anchorIndex, bandIndex) => {
      if (Math.abs(placed[anchorIndex].y - line.y) < Math.abs(placed[anchorLines[band]].y - line.y)) band = bandIndex
    })
    if (Math.abs(placed[anchorLines[band]].y - line.y) > typicalGap * 0.75) return
    line.cells.forEach((cell, cellIndex) => rows[band][line.columns[cellIndex]].push(cell.text))
    lastLine = headerIndex + 1 + index
  })

  // A real table has at least two rows with more than one filled cell.
  if (rows.filter((row) => row.filter((parts) => parts.length).length >= 2).length < 2) return null

  const headerRow = columnCenters.map(() => '')
  header.forEach((cell) => {
    const column = columnOf(cell)
    headerRow[column] = headerRow[column] ? `${headerRow[column]} ${cell.text}` : cell.text
  })
  return {
    rows: [headerRow, ...rows.map((row) => row.map((parts) => parts.join('\n')))],
    firstLine: headerIndex,
    lastLine,
  }
}

/**
 * Positioned runs as document blocks: the text above a table, the table, and the
 * text below it (or just text when there is no table).
 * @returns {Array<{ kind: 'text', text: string } | { kind: 'table', rows: string[][] }>}
 */
export function layoutBlocks(runs) {
  const lines = groupLines(runs)
  if (lines.length === 0) return []
  const table = linesToTable(lines)
  if (!table) return [{ kind: 'text', text: linesToText(lines) }]
  const before = linesToText(lines.slice(0, table.firstLine))
  const after = linesToText(lines.slice(table.lastLine + 1))
  return [
    before && { kind: 'text', text: before },
    { kind: 'table', rows: table.rows },
    after && { kind: 'text', text: after },
  ].filter(Boolean)
}
