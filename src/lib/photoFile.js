/**
 * What a chosen photo really is, read from its first bytes, and what to tell the
 * user when it can't be opened. A file's name and type can't be trusted: phones
 * sometimes give HEIC photos a ".jpg" name, and a photo that is still saving or
 * only in the cloud can arrive empty.
 */

/** Photos above this many pixels may be too large for a phone's browser to open. */
export const LARGE_PHOTO_PIXELS = 12_000_000

export const MAX_PHOTO_MB = 60

const FORMAT_LABELS = { heic: 'HEIC', avif: 'AVIF', tiff: 'TIFF or RAW' }

/** Plain-language reasons, each with what to do next. */
export function describePhotoProblem(reason, format) {
  switch (reason) {
    case 'unreadable':
      return 'Your phone didn’t let SatsOps open this photo. This can happen just after taking it, while it is still saving, or when it is only in the cloud. Choose it again in a moment, or take a screenshot of it and add that.'
    case 'empty':
      return 'This photo is empty, so there’s nothing to read. It may still be downloading: open it in your gallery first, then choose it again.'
    case 'format':
      return `This photo is saved as ${FORMAT_LABELS[format] ?? format}, which this browser can’t open. Take a screenshot of it and add that, or set your camera to save photos as JPEG.`
    case 'not-image':
      return 'This file isn’t a picture, even though its name looks like one. Choose the photo again, or take a screenshot of it and add that.'
    case 'too-large':
      return 'This picture is too large for this device to open. Crop it, or take a screenshot of the part you need, and add that.'
    case 'too-big':
      return `This photo is over ${MAX_PHOTO_MB} MB. Take a screenshot of it, or of the part you need, and add that.`
    default:
      return 'This photo seems damaged or only partly saved, so it can’t be opened. Take the photo again, or add a screenshot of it.'
  }
}

/** A photo that can't be opened. Trying the same file again won't help, so the dialog asks for another. */
export class PhotoError extends Error {
  constructor(reason, format = null) {
    super(describePhotoProblem(reason, format))
    this.name = 'PhotoError'
    this.reason = reason
    this.format = format
  }
}

const ascii = (bytes, start, length) => String.fromCharCode(...bytes.subarray(start, start + length))
const startsWith = (bytes, signature) => signature.every((byte, index) => bytes[index] === byte)

const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1'])

/** The image format in an ISO media file ("ftyp" box): AVIF, HEIC or neither. */
function isoFormat(bytes) {
  const boxSize = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0
  const end = Math.min(bytes.length, boxSize >= 16 ? boxSize : 32)
  const brands = []
  for (let offset = 8; offset + 4 <= end; offset += 4) if (offset !== 12) brands.push(ascii(bytes, offset, 4))
  if (brands.some((brand) => brand === 'avif' || brand === 'avis')) return 'avif'
  return brands.some((brand) => HEIF_BRANDS.has(brand)) ? 'heic' : 'unknown'
}

/**
 * The format the bytes are really in.
 * @param {Uint8Array} bytes the start of the file (64 bytes are enough)
 * @returns {'jpeg' | 'png' | 'gif' | 'webp' | 'bmp' | 'avif' | 'heic' | 'tiff' | 'pdf' | 'unknown'}
 */
export function sniffImageFormat(bytes) {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg'
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  if (ascii(bytes, 0, 4) === 'GIF8') return 'gif'
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'webp'
  if (ascii(bytes, 0, 2) === 'BM') return 'bmp'
  if (ascii(bytes, 4, 4) === 'ftyp') return isoFormat(bytes)
  if (startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) || startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a])) return 'tiff'
  if (ascii(bytes, 0, 5) === '%PDF-') return 'pdf'
  return 'unknown'
}

const u16be = (bytes, at) => (bytes[at] << 8) | bytes[at + 1]
const u16le = (bytes, at) => bytes[at] | (bytes[at + 1] << 8)
const u24le = (bytes, at) => bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16)
const u32be = (bytes, at) => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0
const i32le = (bytes, at) => bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)

/** Start-of-frame markers, which hold a JPEG's size (not DHT C4, JPG C8 or DAC CC). */
const JPEG_FRAME_MARKERS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])

function jpegSize(bytes) {
  let offset = 2
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null
    const marker = bytes[offset + 1]
    if (marker === 0xff) {
      offset += 1 // fill byte
    } else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2 // markers with no length
    } else if (JPEG_FRAME_MARKERS.has(marker)) {
      return { width: u16be(bytes, offset + 7), height: u16be(bytes, offset + 5) }
    } else {
      offset += 2 + u16be(bytes, offset + 2)
    }
  }
  return null
}

function webpSize(bytes) {
  const chunk = ascii(bytes, 12, 4)
  if (bytes.length < (chunk === 'VP8L' ? 25 : 30)) return null
  if (chunk === 'VP8X') return { width: u24le(bytes, 24) + 1, height: u24le(bytes, 27) + 1 }
  if (chunk === 'VP8 ') return { width: u16le(bytes, 26) & 0x3fff, height: u16le(bytes, 28) & 0x3fff }
  if (chunk === 'VP8L') {
    const [b0, b1, b2, b3] = bytes.subarray(21, 25)
    return { width: 1 + (((b1 & 0x3f) << 8) | b0), height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)) }
  }
  return null
}

/**
 * The picture's size in pixels from its header, without decoding it.
 * @param {Uint8Array} bytes the start of the file (a JPEG's size can come after its camera details, up to 64 KB in)
 * @returns {{ width: number, height: number } | null}
 */
export function readImageSize(bytes) {
  const format = sniffImageFormat(bytes)
  let size = null
  if (format === 'jpeg') size = jpegSize(bytes)
  else if (format === 'png' && bytes.length >= 24) size = { width: u32be(bytes, 16), height: u32be(bytes, 20) }
  else if (format === 'gif' && bytes.length >= 10) size = { width: u16le(bytes, 6), height: u16le(bytes, 8) }
  else if (format === 'webp') size = webpSize(bytes)
  else if (format === 'bmp' && bytes.length >= 26) size = { width: Math.abs(i32le(bytes, 18)), height: Math.abs(i32le(bytes, 22)) }
  return size?.width > 0 && size.height > 0 ? size : null
}

/**
 * Why a photo the browser couldn't open failed, from its bytes.
 * @param {Uint8Array} bytes the start of the file
 * @returns {PhotoError}
 */
export function diagnosePhoto(bytes) {
  if (!bytes.length) return new PhotoError('empty')
  const format = sniffImageFormat(bytes)
  if (FORMAT_LABELS[format]) return new PhotoError('format', format)
  if (format === 'unknown' || format === 'pdf') return new PhotoError('not-image')
  const size = readImageSize(bytes)
  if (size && size.width * size.height > LARGE_PHOTO_PIXELS) return new PhotoError('too-large')
  return new PhotoError('damaged')
}
