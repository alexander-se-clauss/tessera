/**
 * Writes FLAC (RFC 9639): 16 bit, mono, with fixed predictors. It keeps the exact number of samples, which a loop needs.
 */
import { createHash } from 'node:crypto'

const BLOCK = 4096
const RATE_CODES = new Map([[8000, 4], [16000, 5], [22050, 6], [24000, 7], [32000, 8], [44100, 9], [48000, 10]])

class Bits {
  bytes = []
  current = 0
  count = 0
  write(value, size) {
    for (let bit = size - 1; bit >= 0; bit -= 1) {
      this.current = (this.current << 1) | (Math.floor(value / 2 ** bit) & 1)
      this.count += 1
      if (this.count === 8) {
        this.bytes.push(this.current)
        this.current = 0
        this.count = 0
      }
    }
  }
  align() { if (this.count > 0) this.write(0, 8 - this.count) }
}

function checksum(bytes, polynomial, size) {
  const top = 1 << (size - 1)
  const mask = 2 ** size - 1
  let value = 0
  for (const byte of bytes) {
    value ^= byte << (size - 8)
    for (let bit = 0; bit < 8; bit += 1) value = (value & top ? (value << 1) ^ polynomial : value << 1) & mask
  }
  return value
}

/** Frame numbers are written like characters in UTF-8. */
function encodeNumber(value) {
  if (value < 0x80) return [value]
  if (value < 0x800) return [0xc0 | (value >> 6), 0x80 | (value & 0x3f)]
  return [0xe0 | (value >> 12), 0x80 | ((value >> 6) & 0x3f), 0x80 | (value & 0x3f)]
}

/** The differences to the prediction. Each order takes the differences of the one before. */
function predict(block) {
  let best = { order: 0, residual: block, sum: Infinity }
  let residual = block
  for (let order = 0; order <= Math.min(4, block.length - 1); order += 1) {
    if (order > 0) residual = residual.slice(1).map((value, index) => value - residual[index])
    const sum = residual.reduce((total, value) => total + Math.abs(value), 0)
    if (sum < best.sum) best = { order, residual, sum }
  }
  return best
}

const unsigned = (value) => (value >= 0 ? value * 2 : -value * 2 - 1)

function bestParameter(values) {
  let best = { parameter: 0, size: Infinity }
  for (let parameter = 0; parameter <= 14; parameter += 1) {
    const size = values.reduce((total, value) => total + (value >>> parameter) + 1 + parameter, 0)
    if (size < best.size) best = { parameter, size }
  }
  return best.parameter
}

function encodeFrame(block, number, rate) {
  const bits = new Bits()
  const isFull = block.length === BLOCK
  bits.write(0xfff8, 16)
  bits.write(isFull ? 12 : 7, 4)
  bits.write(RATE_CODES.get(rate), 4)
  // Mono, 16 bit.
  bits.write(0b00001000, 8)
  encodeNumber(number).forEach((byte) => bits.write(byte, 8))
  if (!isFull) bits.write(block.length - 1, 16)
  bits.write(checksum(bits.bytes, 0x07, 8), 8)

  const { order, residual } = predict(block)
  bits.write(0b00010000 | (order << 1), 8)
  block.slice(0, order).forEach((sample) => bits.write(sample & 0xffff, 16))
  const partitionOrder = isFull ? 4 : 0
  const partition = block.length >> partitionOrder
  bits.write(partitionOrder, 6)
  for (let start = 0; start < block.length; start += partition) {
    const values = residual.slice(Math.max(0, start - order), start + partition - order).map(unsigned)
    const parameter = bestParameter(values)
    bits.write(parameter, 4)
    for (const value of values) {
      for (let rest = value >>> parameter; rest > 0; rest -= 1) bits.write(0, 1)
      bits.write(1, 1)
      bits.write(value & (2 ** parameter - 1), parameter)
    }
  }
  bits.align()
  bits.write(checksum(bits.bytes, 0x8005, 16), 16)
  return Buffer.from(bits.bytes)
}

/** The samples are from -1 to 1. */
export function toFlac(samples, rate) {
  const values = Array.from(samples, (sample) => Math.round(Math.max(-1, Math.min(1, sample)) * 32767))
  const header = new Bits()
  header.write(0x80, 8)
  header.write(34, 24)
  header.write(BLOCK, 16)
  header.write(BLOCK, 16)
  // The sizes of the frames are unknown.
  header.write(0, 48)
  header.write(rate, 20)
  header.write(0, 3)
  header.write(15, 5)
  header.write(values.length, 36)
  const frames = []
  for (let start = 0; start < values.length; start += BLOCK) frames.push(encodeFrame(values.slice(start, start + BLOCK), frames.length, rate))
  const hash = createHash('md5').update(Buffer.from(Int16Array.from(values).buffer)).digest()
  return Buffer.concat([Buffer.from('fLaC'), Buffer.from(header.bytes), hash, ...frames])
}
