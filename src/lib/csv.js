/**
 * CSV (and TSV) parsing: quoted cells, escaped quotes, line breaks inside
 * quotes, CRLF and a byte-order mark. The delimiter (comma, semicolon or tab)
 * is detected from the first line.
 */

function detectDelimiter(text) {
  const firstLine = text.slice(0, text.search(/\r?\n|$/))
  const outsideQuotes = firstLine.replace(/"[^"]*"/g, '')
  const counts = [',', ';', '\t'].map((delimiter) => [delimiter, outsideQuotes.split(delimiter).length - 1])
  counts.sort((a, b) => b[1] - a[1])
  return counts[0][1] > 0 ? counts[0][0] : ','
}

/** @returns {string[][]} rows of trimmed cells, without blank rows */
export function parseCsv(text) {
  const source = text.replace(/^\uFEFF/, '')
  const delimiter = detectDelimiter(source)
  const rows = []
  let row = []
  let cell = ''
  let inQuotes = false

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (inQuotes) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"'
        index += 1
      } else if (char === '"') inQuotes = false
      else cell += char
    } else if (char === '"' && cell.trim() === '') {
      inQuotes = true
      cell = ''
    } else if (char === delimiter) {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += char
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }

  return rows.map((cells) => cells.map((value) => value.trim())).filter((cells) => cells.some(Boolean))
}
