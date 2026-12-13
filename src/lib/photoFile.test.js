import { describe, expect, it } from 'vitest'
import { describePhotoProblem, diagnosePhoto, PhotoError, readImageSize, sniffImageFormat } from './photoFile.js'

const text = (value) => [...value].map((char) => char.charCodeAt(0))
const u16be = (value) => [value >> 8, value & 0xff]
const u16le = (value) => [value & 0xff, value >> 8]
const u24le = (value) => [value & 0xff, (value >> 8) & 0xff, value >> 16]
const u32be = (value) => [value >>> 24, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
const u32le = (value) => [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >>> 24) & 0xff]
const bytes = (...parts) => new Uint8Array(parts.flat())

/** A JPEG header: camera details (APP1), a Huffman table (C4, which is not a frame) and then the frame. */
const jpeg = (width, height, frameMarker = 0xc0) =>
  bytes(
    [0xff, 0xd8],
    [0xff, 0xe1, ...u16be(2 + 300)],
    new Array(300).fill(0),
    [0xff, 0xc4, ...u16be(2 + 4), 1, 2, 3, 4],
    [0xff, frameMarker, ...u16be(17), 8, ...u16be(height), ...u16be(width), 3],
    new Array(9).fill(0),
  )
const png = (width, height) => bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], u32be(13), text('IHDR'), u32be(width), u32be(height), [8, 2, 0, 0, 0])
const gif = (width, height) => bytes(text('GIF89a'), u16le(width), u16le(height), [0, 0, 0])
const webp = (chunk, body) => bytes(text('RIFF'), u32le(100), text('WEBP'), text(chunk), u32le(body.length), body)
const bmp = (width, height) => bytes(text('BM'), new Array(16).fill(0), u32le(width), u32le(height), new Array(8).fill(0))
const iso = (...brands) => bytes(u32be(8 + brands.length * 4 + 4), text('ftyp'), text(brands[0]), [0, 0, 0, 0], ...brands.slice(1).map(text))

describe('sniffImageFormat', () => {
  it('knows a picture by its first bytes, whatever its name says', () => {
    expect(sniffImageFormat(jpeg(10, 10))).toBe('jpeg')
    expect(sniffImageFormat(png(10, 10))).toBe('png')
    expect(sniffImageFormat(gif(10, 10))).toBe('gif')
    expect(sniffImageFormat(webp('VP8X', new Array(10).fill(0)))).toBe('webp')
    expect(sniffImageFormat(bmp(10, 10))).toBe('bmp')
    expect(sniffImageFormat(bytes(text('II*'), [0]))).toBe('tiff')
    expect(sniffImageFormat(bytes(text('MM'), [0, 42]))).toBe('tiff')
    expect(sniffImageFormat(bytes(text('%PDF-1.7')))).toBe('pdf')
  })

  it('tells HEIC from AVIF photos by their brands', () => {
    expect(sniffImageFormat(iso('heic', 'mif1', 'heic'))).toBe('heic')
    expect(sniffImageFormat(iso('mif1', 'mif1', 'heic'))).toBe('heic')
    expect(sniffImageFormat(iso('heix', 'mif1'))).toBe('heic')
    expect(sniffImageFormat(iso('avif', 'mif1', 'miaf'))).toBe('avif')
    expect(sniffImageFormat(iso('mif1', 'avif', 'mif1'))).toBe('avif')
    expect(sniffImageFormat(iso('isom', 'mp41'))).toBe('unknown')
  })

  it('finds nothing in text or an empty file', () => {
    expect(sniffImageFormat(bytes(text('not a picture at all')))).toBe('unknown')
    expect(sniffImageFormat(new Uint8Array())).toBe('unknown')
  })
})

describe('readImageSize', () => {
  it('reads a JPEG’s size from its frame, past its camera details and tables', () => {
    expect(readImageSize(jpeg(4000, 3000))).toEqual({ width: 4000, height: 3000 })
    expect(readImageSize(jpeg(16320, 12240, 0xc2))).toEqual({ width: 16320, height: 12240 }) // progressive
  })

  it('reads PNG, GIF, BMP and all three kinds of WebP', () => {
    expect(readImageSize(png(1080, 20000))).toEqual({ width: 1080, height: 20000 })
    expect(readImageSize(gif(640, 480))).toEqual({ width: 640, height: 480 })
    expect(readImageSize(bmp(800, -600))).toEqual({ width: 800, height: 600 }) // stored top-down
    expect(readImageSize(webp('VP8X', [0, 0, 0, 0, ...u24le(4031), ...u24le(3023)]))).toEqual({ width: 4032, height: 3024 })
    expect(readImageSize(webp('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, ...u16le(1920), ...u16le(1080), 0, 0]))).toEqual({ width: 1920, height: 1080 })
    const lossless = (1000 - 1) | ((750 - 1) << 14)
    expect(readImageSize(webp('VP8L', [0x2f, ...u32le(lossless)]))).toEqual({ width: 1000, height: 750 })
  })

  it('gives up on a cut-off header or a format it can’t measure', () => {
    expect(readImageSize(jpeg(4000, 3000).subarray(0, 200))).toBeNull()
    expect(readImageSize(png(10, 10).subarray(0, 20))).toBeNull()
    expect(readImageSize(iso('heic', 'mif1'))).toBeNull()
    expect(readImageSize(bytes(text('hello')))).toBeNull()
  })
})

describe('diagnosePhoto', () => {
  const reasonOf = (data) => {
    const error = diagnosePhoto(data)
    expect(error).toBeInstanceOf(PhotoError)
    return [error.reason, error.format]
  }

  it('explains why a photo couldn’t be opened', () => {
    expect(reasonOf(new Uint8Array())).toEqual(['empty', null])
    expect(reasonOf(iso('heic', 'mif1'))).toEqual(['format', 'heic'])
    expect(reasonOf(iso('avif', 'mif1'))).toEqual(['format', 'avif'])
    expect(reasonOf(bytes(text('II*'), [0]))).toEqual(['format', 'tiff'])
    expect(reasonOf(bytes(text('not a picture at all')))).toEqual(['not-image', null])
    expect(reasonOf(bytes(text('%PDF-1.7')))).toEqual(['not-image', null])
    expect(reasonOf(png(1080, 20000))).toEqual(['too-large', null])
    expect(reasonOf(png(1080, 2400))).toEqual(['damaged', null])
    expect(reasonOf(jpeg(4000, 3000).subarray(0, 100))).toEqual(['damaged', null])
  })

  it('says what to do in plain words', () => {
    expect(diagnosePhoto(iso('heic', 'mif1')).message).toBe(
      'This photo is saved as HEIC, which this browser can’t open. Take a screenshot of it and add that, or set your camera to save photos as JPEG.',
    )
    expect(new PhotoError('unreadable').message).toMatch(/^Your phone didn’t let SatsOps open this photo\./)
    expect(new PhotoError('too-big').message).toBe('This photo is over 60 MB. Take a screenshot of it, or of the part you need, and add that.')
    expect(describePhotoProblem('damaged')).toMatch(/damaged or only partly saved/)
    expect(new PhotoError('empty').name).toBe('PhotoError')
  })
})
