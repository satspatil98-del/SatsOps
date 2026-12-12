/**
 * Read the sheets of an Excel workbook (.xlsx) as rows of text. Dates and
 * times stored as numbers come out as "YYYY-MM-DD" and "HH:mm"; merged cells
 * repeat their value across the merged area.
 */
import { attr, child, children, descendants, parseXml } from './officeXml.js'
import { readZip } from './zip.js'

const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 27, 28, 29, 30, 31, 34, 35, 36, 50, 51, 52, 53, 54, 57, 58])
const BUILTIN_TIME_FORMATS = new Set([18, 19, 20, 21, 32, 33, 45, 46, 47, 55, 56])
const pad = (value) => String(value).padStart(2, '0')

/** 'date' | 'time' | 'datetime' | null for a number format. */
export function classifyNumberFormat(id, code = '') {
  if (BUILTIN_TIME_FORMATS.has(id)) return 'time'
  if (id === 22) return 'datetime'
  if (BUILTIN_DATE_FORMATS.has(id)) return 'date'
  const bare = code
    .replace(/"[^"]*"/g, '')
    .replace(/\[(?![hms]\])[^\]]*\]/gi, '')
    .replace(/\\./g, '')
    .toLowerCase()
  const hasDate = /[dy]/.test(bare)
  const hasTime = /[hs]/.test(bare)
  if (hasDate && hasTime) return 'datetime'
  if (hasDate) return 'date'
  return hasTime ? 'time' : null
}

/** Excel serial number → "YYYY-MM-DD", "HH:mm" or both. */
export function formatSerial(serial, kind, is1904 = false) {
  const days = Math.floor(serial)
  const minutes = Math.round((serial - days) * 1440) % 1440
  const time = `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
  if (kind === 'time') return time
  const epoch = is1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)
  const date = new Date(epoch + days * 86_400_000)
  const dateKey = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
  return kind === 'datetime' && minutes ? `${dateKey} ${time}` : dateKey
}

const formatNumber = (value) => {
  const number = Number(value)
  return Number.isFinite(number) ? String(Number(number.toPrecision(12))) : value
}

/** "C12" → { row: 11, column: 2 } */
function parseRef(ref) {
  const [, letters, digits] = ref.match(/^([A-Z]+)(\d+)$/i) ?? []
  if (!letters) return null
  const column = [...letters.toUpperCase()].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0) - 1
  return { row: Number(digits) - 1, column }
}

const textOf = (element) =>
  descendants(element, 't')
    .filter((node) => node.parentNode.localName !== 'rPh')
    .map((node) => node.textContent)
    .join('')

function resolveTarget(target) {
  if (target.startsWith('/')) return target.slice(1)
  return `xl/${target.replace(/^\.\//, '')}`
}

function readStyles(doc) {
  if (!doc) return []
  const customFormats = new Map(descendants(doc, 'numFmt').map((format) => [Number(attr(format, 'numFmtId')), attr(format, 'formatCode') ?? '']))
  const cellXfs = descendants(doc, 'cellXfs')[0]
  if (!cellXfs) return []
  return children(cellXfs, 'xf').map((xf) => {
    const id = Number(attr(xf, 'numFmtId') ?? 0)
    return classifyNumberFormat(id, customFormats.get(id))
  })
}

function readSheet(doc, sharedStrings, styles, is1904) {
  const grid = []
  for (const cell of descendants(doc, 'c')) {
    const position = parseRef(attr(cell, 'r') ?? '')
    if (!position) continue
    const type = attr(cell, 't')
    const raw = child(cell, 'v')?.textContent ?? ''
    let value = ''
    if (type === 's') value = sharedStrings[Number(raw)] ?? ''
    else if (type === 'inlineStr') value = textOf(child(cell, 'is') ?? cell)
    else if (type === 'str') value = raw
    else if (type === 'b') value = raw === '1' ? 'TRUE' : 'FALSE'
    else if (type === 'e') value = ''
    else if (raw !== '') {
      const kind = styles[Number(attr(cell, 's') ?? 0)]
      value = kind && Number.isFinite(Number(raw)) ? formatSerial(Number(raw), kind, is1904) : formatNumber(raw)
    }
    ;(grid[position.row] ??= [])[position.column] = value.trim()
  }

  for (const merge of descendants(doc, 'mergeCell')) {
    const [from, to] = (attr(merge, 'ref') ?? '').split(':').map(parseRef)
    if (!from || !to) continue
    const value = grid[from.row]?.[from.column] ?? ''
    for (let row = from.row; row <= to.row; row += 1) {
      for (let column = from.column; column <= to.column; column += 1) (grid[row] ??= [])[column] = value
    }
  }

  return Array.from(grid, (row = []) => Array.from(row, (value) => value ?? '')).filter((row) => row.some(Boolean))
}

/**
 * @param {Uint8Array} bytes
 * @returns {Promise<Array<{ name: string, rows: string[][] }>>}
 */
export async function readXlsx(bytes) {
  const files = await readZip(bytes, (name) => (name.startsWith('xl/') && name.endsWith('.xml')) || name.endsWith('.rels'))
  const workbook = files.get('xl/workbook.xml')
  if (!workbook) throw new Error('This file isn’t an Excel workbook.')
  const workbookDoc = parseXml(workbook)
  const relations = files.get('xl/_rels/workbook.xml.rels')
  const targets = new Map(relations ? descendants(parseXml(relations), 'Relationship').map((rel) => [attr(rel, 'Id'), attr(rel, 'Target')]) : [])
  const sharedStrings = files.has('xl/sharedStrings.xml') ? descendants(parseXml(files.get('xl/sharedStrings.xml')), 'si').map(textOf) : []
  const styles = readStyles(files.has('xl/styles.xml') ? parseXml(files.get('xl/styles.xml')) : null)
  const date1904 = attr(descendants(workbookDoc, 'workbookPr')[0], 'date1904')
  const is1904 = date1904 === '1' || date1904 === 'true'

  return descendants(workbookDoc, 'sheet')
    .map((sheet, index) => {
      const target = targets.get(attr(sheet, 'id'))
      const path = target ? resolveTarget(target) : `xl/worksheets/sheet${index + 1}.xml`
      const data = files.get(path)
      return { name: attr(sheet, 'name') ?? `Sheet ${index + 1}`, rows: data ? readSheet(parseXml(data), sharedStrings, styles, is1904) : [] }
    })
    .filter((sheet) => sheet.rows.length > 0)
}
