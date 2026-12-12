/**
 * Read a Word document (.docx) as blocks in reading order: runs of
 * paragraphs become text blocks and tables become rows of cell text.
 * Merged cells repeat their value across the merged area.
 */
import { attr, child, children, parseXml } from './officeXml.js'
import { readZip } from './zip.js'

/** Text of one element: runs, tabs and line breaks; paragraphs on new lines. Skips deleted text and field codes. */
function textOf(node) {
  let text = ''
  for (const element of node.children) {
    switch (element.localName) {
      case 't':
        text += element.textContent
        break
      case 'tab':
        text += ' '
        break
      case 'br':
      case 'cr':
        text += '\n'
        break
      case 'delText':
      case 'instrText':
      case 'rPr':
      case 'pPr':
        break
      case 'p':
        text += `${text && !text.endsWith('\n') ? '\n' : ''}${textOf(element)}`
        break
      default:
        text += textOf(element)
    }
  }
  return text
}

function readTable(table) {
  const rows = []
  for (const row of children(table, 'tr')) {
    const cells = []
    for (const cell of children(row, 'tc')) {
      const properties = child(cell, 'tcPr')
      const span = Number(attr(child(properties, 'gridSpan'), 'val') ?? 1)
      const verticalMerge = child(properties, 'vMerge')
      const isContinuation = verticalMerge && attr(verticalMerge, 'val') !== 'restart'
      for (let index = 0; index < span; index += 1) {
        const column = cells.length
        cells.push(isContinuation ? (rows.at(-1)?.[column] ?? '') : textOf(cell).trim())
      }
    }
    if (cells.some(Boolean)) rows.push(cells)
  }
  return rows
}

/** Body content, unwrapping content controls (<w:sdt>). */
function* bodyElements(node) {
  for (const element of node.children) {
    if (element.localName === 'sdt') yield* bodyElements(child(element, 'sdtContent') ?? element)
    else yield element
  }
}

/**
 * @param {Uint8Array} bytes
 * @returns {Promise<Array<{ kind: 'text', text: string } | { kind: 'table', rows: string[][] }>>}
 */
export async function readDocx(bytes) {
  const files = await readZip(bytes, (name) => name === 'word/document.xml')
  const document = files.get('word/document.xml')
  if (!document) throw new Error('This file isn’t a Word document.')
  const body = parseXml(document).getElementsByTagNameNS('*', 'body')[0]
  const blocks = []
  let paragraphs = []
  const flush = () => {
    const text = paragraphs.join('\n').replace(/\n{3,}/g, '\n\n').trim()
    if (text) blocks.push({ kind: 'text', text })
    paragraphs = []
  }
  for (const element of bodyElements(body)) {
    if (element.localName === 'p') paragraphs.push(textOf(element))
    else if (element.localName === 'tbl') {
      flush()
      const rows = readTable(element)
      if (rows.length) blocks.push({ kind: 'table', rows })
    }
  }
  flush()
  return blocks
}
