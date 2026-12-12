/**
 * A small ZIP reader for Office files (.xlsx, .docx), which are ZIP archives
 * of XML. Supports stored and deflated entries, inflated with the browser's
 * built-in DecompressionStream, so no library is needed.
 */

const END_OF_CENTRAL_DIRECTORY = 0x06054b50
const CENTRAL_DIRECTORY_ENTRY = 0x02014b50
const LOCAL_FILE_HEADER = 0x04034b50

async function inflateRaw(bytes) {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  }).pipeThrough(new DecompressionStream('deflate-raw'))
  const reader = stream.getReader()
  const chunks = []
  let length = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    length += value.length
  }
  const output = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.length
  }
  return output
}

/**
 * Read entries from a ZIP archive.
 * @param {Uint8Array} bytes
 * @param {(name: string) => boolean} [include] which entries to extract (default: all)
 * @returns {Promise<Map<string, Uint8Array>>}
 */
export async function readZip(bytes, include = () => true) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = -1
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 22 - 0xffff); offset -= 1) {
    if (view.getUint32(offset, true) === END_OF_CENTRAL_DIRECTORY) {
      end = offset
      break
    }
  }
  if (end === -1) throw new Error('This file isn’t a valid Office document.')

  const entryCount = view.getUint16(end + 10, true)
  let offset = view.getUint32(end + 16, true)
  const decoder = new TextDecoder()
  const entries = new Map()

  for (let index = 0; index < entryCount; index += 1) {
    if (view.getUint32(offset, true) !== CENTRAL_DIRECTORY_ENTRY) throw new Error('This file is damaged.')
    const method = view.getUint16(offset + 10, true)
    const compressedSize = view.getUint32(offset + 20, true)
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    const localOffset = view.getUint32(offset + 42, true)
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength))
    offset += 46 + nameLength + extraLength + commentLength

    if (!include(name) || name.endsWith('/')) continue
    if (view.getUint32(localOffset, true) !== LOCAL_FILE_HEADER) throw new Error('This file is damaged.')
    const dataStart = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true)
    const data = bytes.subarray(dataStart, dataStart + compressedSize)
    if (method === 0) entries.set(name, data)
    else if (method === 8) entries.set(name, await inflateRaw(data))
    else throw new Error('This file uses a compression method SatsOps can’t read.')
  }
  return entries
}
