/** A small synthesizer. Everything is calculated, so the pack contains no samples or recordings. */
export const RATE = 22050
/** Harmonics above this are left out, because they would alias. */
const HIGHEST = 9000

const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** The frequency of a note such as "F#5" or "Eb4". */
export function frequency(note) {
  const [, letter, sign, octave] = /^([A-G])([#b]?)(\d)$/.exec(note) ?? []
  if (!letter) throw new Error(`Unknown note: ${note}`)
  const semitone = NAMES[letter] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0) + (Number(octave) + 1) * 12
  return 440 * 2 ** ((semitone - 69) / 12)
}

/** The same noise in every run, so that the files only change when their settings do. */
function createNoise(seed = 1) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 31 - 1
  }
}

/** The level of each harmonic. The first one is the fundamental. */
const WAVES = {
  sine: () => (n) => (n === 1 ? 1 : 0),
  triangle: () => (n) => (n % 2 ? 0.8 / n ** 2 * (n % 4 === 1 ? 1 : -1) : 0),
  square: () => (n) => (n % 2 ? 0.6 / n : 0),
  pulse: () => (n) => 0.8 * Math.sin(Math.PI * n * 0.25) / n,
  saw: () => (n) => 0.5 / n,
  flute: () => (n) => [0, 0.8, 0.22, 0.1, 0.03][n] ?? 0,
}

/**
 * Adds a tone. `to` slides the pitch, `decay` is the time constant of the fading, and `partials` are frequencies relative to
 * the fundamental for metal and bells. With `wrap`, what reaches past the end is mixed into the beginning.
 */
export function tone(out, { at = 0, f, to = f, duration, gain = 1, wave = 'sine', attack = 0.004, release = 0.02, decay = Infinity, vibrato = 0, partials, softness = 0, wrap = false }) {
  const start = Math.round(at * RATE)
  const length = Math.round((duration + release) * RATE)
  const level = WAVES[wave]()
  const harmonics = partials
    ? partials.map(([ratio, amount, speed = 1]) => ({ ratio, amount, speed }))
    : Array.from({ length: 24 }, (_, index) => ({ ratio: index + 1, amount: level(index + 1) / (1 + softness * index), speed: 1 }))
  const used = harmonics.filter(({ ratio, amount }) => amount && ratio * Math.max(f, to) < HIGHEST)
  let phase = 0
  for (let index = 0; index < length; index += 1) {
    const position = start + index
    if (!wrap && position >= out.length) return
    const time = index / RATE
    const pitch = f * (to / f) ** Math.min(1, time / duration)
    phase += 2 * Math.PI * pitch * (1 + vibrato * Math.min(1, time * 3) * Math.sin(2 * Math.PI * 5.2 * time)) / RATE
    const envelope = Math.min(1, time / attack) * Math.min(1, (duration + release - time) / release)
    let value = 0
    for (const { ratio, amount, speed } of used) value += amount * Math.sin(phase * ratio) * Math.exp(-time * speed / decay)
    out[position % out.length] += value * envelope * gain
  }
}

/** Adds noise around a frequency, which can slide. A low `q` sounds wide, a high one whistles. */
export function noise(out, { at = 0, f, to = f, duration, gain = 1, q = 0.8, attack = 0.002, release = 0.02, decay = Infinity, seed = 1, wrap = false }) {
  const start = Math.round(at * RATE)
  const length = Math.round((duration + release) * RATE)
  const next = createNoise(seed)
  let low = 0
  let band = 0
  for (let index = 0; index < length; index += 1) {
    const position = start + index
    if (!wrap && position >= out.length) return
    const time = index / RATE
    const cutoff = 2 * Math.sin(Math.PI * Math.min(f * (to / f) ** Math.min(1, time / duration), RATE / 7) / RATE)
    low += cutoff * band
    band += cutoff * (next() - low - band / q)
    const envelope = Math.min(1, time / attack) * Math.min(1, (duration + release - time) / release) * Math.exp(-time / decay)
    out[position % out.length] += band * envelope * gain
  }
}

/** Repeats the sound quietly. In a loop, the echoes of the end are already in the beginning. */
export function echo(out, { delay, feedback, mix, wrap = false }) {
  const offset = Math.round(delay * RATE)
  const wet = new Float64Array(out.length)
  let muffled = 0
  // A second round fills the beginning of a loop with the echoes of its end.
  for (let round = 0; round < (wrap ? 2 : 1); round += 1) {
    for (let index = 0; index < out.length; index += 1) {
      const from = index - offset
      const source = from >= 0 ? from : wrap ? from + out.length : -1
      const value = source < 0 ? 0 : out[source] + wet[source] * feedback
      muffled += 0.45 * (value - muffled)
      wet[index] = muffled
    }
  }
  for (let index = 0; index < out.length; index += 1) out[index] += wet[index] * mix
}

/** The highest level, and the average one of the loudest 50 ms, which is how loud an effect seems. */
export function measure(samples) {
  const size = Math.min(samples.length, Math.round(RATE * 0.05))
  let peak = 0
  let loudest = 0
  let sum = 0
  let total = 0
  for (let index = 0; index < samples.length; index += 1) {
    peak = Math.max(peak, Math.abs(samples[index]))
    total += samples[index] ** 2
    sum += samples[index] ** 2 - (index >= size ? samples[index - size] ** 2 : 0)
    loudest = Math.max(loudest, sum)
  }
  return { peak, loudest: Math.sqrt(loudest / size), average: Math.sqrt(total / samples.length) }
}

export function scale(samples, factor) {
  return samples.map((sample) => sample * factor)
}
