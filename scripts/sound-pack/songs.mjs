/**
 * The songs as notes. All melodies were written for this pack.
 * A bar has eight steps (eighth notes). "D5:3" is a note of three steps and "-:2" is a rest.
 */
import { echo, frequency, noise, RATE, tone } from './synth.mjs'

const STEPS = 8
const BELL = [[1, 1], [2.76, 0.4, 2], [5.4, 0.15, 4]]

const CHORDS = {
  C: ['C', 'E', 'G'], Cm: ['C', 'Eb', 'G'], Db: ['Db', 'F', 'Ab'], D: ['D', 'F#', 'A'], Dm: ['D', 'F', 'A'], Em: ['E', 'G', 'B'], E: ['E', 'G#', 'B'],
  F: ['F', 'A', 'C'], Fm: ['F', 'Ab', 'C'], 'F#m': ['F#', 'A', 'C#'], G: ['G', 'B', 'D'], Ab: ['Ab', 'C', 'Eb'], A: ['A', 'C#', 'E'], Am: ['A', 'C', 'E'],
  Bm: ['B', 'D', 'F#'], B: ['B', 'D#', 'F#'],
}

const SONGS = {
  village: {
    tempo: 96,
    chords: 'G Em C D G Bm C D Em C G D Em Am D G',
    melody: `D5:2 G5:1 A5:1 B5:3 A5:1 | G5:2 E5:2 D5:4 | E5:2 G5:2 E5:1 D5:1 C5:2 | D5:3 E5:1 D5:4
      D5:2 G5:1 A5:1 B5:3 D6:1 | D6:2 B5:2 F#5:4 | G5:2 E5:2 G5:1 A5:1 G5:2 | F#5:2 E5:1 F#5:1 D5:2 -:2
      B5:3 A5:1 G5:2 B5:2 | C6:3 B5:1 A5:2 G5:2 | B5:2 D6:2 B5:1 A5:1 G5:2 | A5:6 -:2
      G5:2 F#5:1 E5:1 B5:4 | A5:2 G5:1 E5:1 C6:4 | B5:2 A5:2 G5:1 A5:1 F#5:2 | G5:5 -:3`,
    lead: { wave: 'flute', gain: 0.34, vibrato: 0.004, attack: 0.03, release: 0.09 },
    bar({ add, chord, at, step }) {
      add.bass(chord[0], 2, at, step * 3.5, 0.34)
      add.bass(chord[2], 2, at + step * 4, step * 3.5, 0.26)
      // A broken chord like on a guitar.
      ;[0, 1, 2, 1, 0, 2, 1, 2].forEach((index, beat) => add.pluck(chord[index], beat === 4 ? 5 : 4, at + step * beat, beat % 4 ? 0.13 : 0.18))
    },
    echo: { delay: 0.31, feedback: 0.35, mix: 0.25 },
  },
  overworld: {
    tempo: 126,
    chords: 'D C G D D C G A D C G D Bm G A D G A F#m Bm G A C A',
    melody: `D5:3 F#5:1 A5:4 | G5:2 E5:1 G5:1 C6:4 | B5:3 A5:1 G5:2 B5:2 | A5:6 F#5:1 G5:1
      A5:3 F#5:1 D5:2 F#5:2 | E5:2 G5:2 C6:2 B5:1 A5:1 | B5:2 D6:2 B5:2 G5:2 | A5:4 C#6:2 E6:2
      D6:3 A5:1 F#5:4 | E5:1 G5:1 C6:2 G5:4 | B5:3 C6:1 D6:2 B5:2 | A5:6 -:2
      F#5:2 B5:2 D6:3 C#6:1 | B5:2 G5:2 D5:4 | E5:2 A5:2 C#6:2 B5:1 C#6:1 | D6:6 -:2
      B5:4 D6:3 B5:1 | C#6:4 E6:4 | C#6:3 A5:1 F#5:4 | D6:2 C#6:1 B5:1 F#5:4
      G5:2 A5:1 B5:1 D6:4 | E6:3 D6:1 C#6:2 A5:2 | C6:4 G5:2 E5:2 | A5:2 B5:2 C#6:2 -:2`,
    lead: { wave: 'pulse', softness: 0.25, gain: 0.26, vibrato: 0.003, attack: 0.012, release: 0.05 },
    bar({ add, chord, at, step, index }) {
      ;[0, 3, 4, 6].forEach((beat) => add.bass(chord[beat === 6 ? 2 : 0], 2, at + step * beat, step * 1.2, 0.34))
      add.pad(chord, 4, at, step * 8, 0.05)
      ;[2, 3, 6].forEach((beat) => chord.forEach((note) => add.pluck(note, 4, at + step * beat, 0.08)))
      add.kick(at, 0.4)
      add.kick(at + step * 4, 0.3)
      add.snare(at + step * 2, 0.16)
      add.snare(at + step * 6, 0.16)
      if (index % 4 === 3) add.snare(at + step * 7, 0.12)
    },
    echo: { delay: 0.238, feedback: 0.3, mix: 0.18 },
  },
  dungeon: {
    tempo: 72,
    chords: 'Em F Em F Am Em F B Em F C B',
    melody: `B5:3 E5:1 G5:4 | F5:3 A5:1 C6:4 | B5:6 -:2 | A5:2 F5:2 E5:4
      C6:3 B5:1 A5:4 | G5:2 F#5:2 E5:4 | F5:4 C6:3 A5:1 | B5:6 -:2
      E6:3 B5:1 G5:4 | F5:2 C6:2 A5:4 | G5:3 E5:1 C5:4 | D#5:4 F#5:2 -:2`,
    lead: { partials: BELL, gain: 0.2, decay: 0.7, release: 0.5 },
    bar({ add, chord, at, step, index }) {
      add.pad(chord, 3, at, step * 8, 0.09)
      add.bass(chord[0], 2, at, step * 5, 0.32)
      // A slow heartbeat, and drops of water at changing moments.
      add.kick(at, 0.3)
      add.kick(at + step, 0.18)
      add.drop(at + step * [5, 2.5, 6.5, 3.5][index % 4], [1900, 2300, 1700][index % 3])
    },
    echo: { delay: 0.42, feedback: 0.55, mix: 0.45 },
  },
  battle: {
    tempo: 150,
    chords: 'Am Am F G Am Am F E Dm Am Dm E F G Am E Am F G E Am F Dm E',
    melody: `A4:1 C5:1 E5:1 A5:2 G5:1 E5:2 | A5:1 G5:1 E5:1 C5:2 D5:1 E5:2 | F5:1 A5:1 C6:1 A5:2 F5:1 C5:2 | B5:2 G5:1 D5:1 G5:2 B5:2
      A4:1 C5:1 E5:1 A5:2 G5:1 E5:2 | C6:2 B5:1 A5:2 G5:1 E5:2 | A5:1 F5:1 C5:1 F5:2 A5:1 C6:2 | B5:3 G#5:1 E5:4
      D6:3 C6:1 A5:2 F5:2 | E5:2 A5:2 C6:4 | D6:2 F6:2 D6:1 C6:1 A5:2 | B5:2 G#5:2 E5:4
      A5:3 G5:1 F5:2 A5:2 | B5:3 A5:1 G5:2 B5:2 | C6:2 B5:1 C6:1 E6:4 | D6:2 B5:2 G#5:2 E5:2
      E6:1 C6:1 A5:1 E6:1 C6:1 A5:1 E5:2 | F6:1 C6:1 A5:1 F6:1 C6:1 A5:1 F5:2 | D6:1 B5:1 G5:1 D6:1 B5:1 G5:1 D5:2 | B5:1 G#5:1 E5:1 B5:1 G#5:1 E5:1 B4:2
      E6:1 C6:1 A5:1 E6:1 C6:1 A5:1 E5:2 | A5:2 C6:2 F6:4 | E6:1 D6:1 C6:1 A5:1 F5:2 D5:2 | E5:1 G#5:1 B5:1 D6:1 E6:2 -:2`,
    lead: { wave: 'square', softness: 0.2, gain: 0.26, attack: 0.006, release: 0.03 },
    bar({ add, chord, at, step, index }) {
      for (let beat = 0; beat < STEPS; beat += 1) {
        add.bass(chord[0], beat % 4 === 3 ? 3 : 2, at + step * beat, step * 0.7, 0.36)
        add.hat(at + step * beat, beat % 2 ? 0.05 : 0.09)
      }
      ;[0, 3, 6].forEach((beat) => chord.forEach((note) => add.pluck(note, 4, at + step * beat, 0.1)))
      add.kick(at, 0.5)
      add.kick(at + step * 4, 0.5)
      add.snare(at + step * 2, 0.24)
      add.snare(at + step * 6, 0.24)
      if (index % 4 === 3) [7, 7.5].forEach((beat) => add.snare(at + step * beat, 0.18))
    },
    echo: { delay: 0.2, feedback: 0.2, mix: 0.12 },
  },
  'boss-battle': {
    tempo: 164,
    chords: 'Cm Cm Db Cm Cm Ab Db G Fm Cm Db G Fm Cm Db G Cm Ab Fm G Cm Db Fm G',
    melody: `C5:2 G5:1 F#5:2 G5:1 Eb5:2 | C5:2 Eb5:1 D5:2 Eb5:1 C5:2 | Db5:2 Ab5:1 G5:2 Ab5:1 F5:2 | G5:3 Eb5:1 C5:4
      C5:2 G5:1 F#5:2 G5:1 C6:2 | C6:2 Ab5:1 Eb5:2 Ab5:1 C6:2 | Db6:3 Ab5:1 F5:2 Ab5:2 | B5:3 D6:1 G5:4
      C6:4 Ab5:2 F5:2 | G5:4 Eb5:2 C5:2 | F5:2 Ab5:2 Db6:4 | D6:2 B5:2 G5:4
      Ab5:2 C6:2 F6:3 Eb6:1 | Eb6:2 C6:2 G5:4 | Db6:1 C6:1 Db6:1 F6:1 Db6:2 Ab5:2 | B5:4 D6:4
      Eb6:1 D6:1 C6:1 G5:1 Eb6:1 D6:1 C6:2 | Eb6:1 C6:1 Ab5:1 Eb5:1 Eb6:1 C6:1 Ab5:2 | F6:1 Eb6:1 C6:1 Ab5:1 F6:1 Eb6:1 C6:2 | D6:1 B5:1 G5:1 F5:1 D6:1 B5:1 G5:2
      C6:6 G5:2 | Ab5:6 F5:2 | Ab5:2 G5:2 F5:2 Eb5:2 | D5:2 G5:2 B5:2 -:2`,
    lead: { wave: 'saw', softness: 0.15, gain: 0.3, vibrato: 0.004, attack: 0.008, release: 0.04 },
    bar({ add, chord, at, step, index }) {
      ;[0, 1, 2, 3, 4, 5, 6, 7].forEach((beat) => add.bass(chord[beat === 6 ? 2 : 0], beat === 3 || beat === 7 ? 2 : 1, at + step * beat, step * 0.75, 0.42))
      add.pad(chord, 3, at, step * 8, 0.08)
      ;[0, 3, 6].forEach((beat) => { add.kick(at + step * beat, 0.55); chord.forEach((note) => add.pluck(note, 3, at + step * beat, 0.12)) })
      ;[2, 6].forEach((beat) => add.snare(at + step * beat, 0.26))
      ;[1, 3, 5, 7].forEach((beat) => add.hat(at + step * beat, 0.08))
      if (index % 8 === 0) add.crash(at, 0.16)
      if (index % 4 === 3) [5, 5.5, 6.5, 7, 7.5].forEach((beat) => add.snare(at + step * beat, 0.18))
    },
    echo: { delay: 0.183, feedback: 0.25, mix: 0.14 },
  },
}

/** The notes of each bar. A wrong length would shift everything behind it. */
function readMelody(text) {
  const bars = text.split(/[|\n]/).map((bar) => bar.trim()).filter(Boolean)
    .map((bar) => bar.split(/\s+/).map((note) => { const [name, steps] = note.split(':'); return { name, steps: Number(steps) } }))
  bars.forEach((bar, index) => {
    const steps = bar.reduce((sum, note) => sum + note.steps, 0)
    if (steps !== STEPS) throw new Error(`Bar ${index + 1} has ${steps} steps`)
  })
  return bars
}

/**
 * Browsers convert a file to the rate of the output and take what is outside of it as silence. Without a zero at both ends,
 * that would click. The seam is just before the first beat, which covers the short dip.
 */
function closeLoop(samples) {
  const offset = Math.round(0.005 * RATE)
  const fade = Math.round(0.004 * RATE)
  const moved = samples.map((_, index) => samples[(index - offset + samples.length) % samples.length])
  for (let index = 0; index < fade; index += 1) {
    const factor = (1 - Math.cos(Math.PI * index / fade)) / 2
    moved[index] *= factor
    moved[moved.length - 1 - index] *= factor
  }
  return moved
}

export function renderSong(id) {
  const song = SONGS[id]
  const step = 30 / song.tempo
  const chords = song.chords.split(' ')
  const melody = readMelody(song.melody)
  if (melody.length !== chords.length) throw new Error(`${id} has ${melody.length} bars and ${chords.length} chords`)
  const out = new Float64Array(Math.round(chords.length * STEPS * step * RATE))
  const wrap = true
  let seed = 1
  const add = {
    bass: (note, octave, at, duration, gain) => tone(out, { at, f: frequency(note + octave), duration, gain, wave: 'saw', softness: 0.8, attack: 0.008, release: 0.04, decay: 0.9, wrap }),
    pluck: (note, octave, at, gain) => tone(out, { at, f: frequency(note + octave), duration: 0.5, gain, wave: 'pulse', softness: 0.6, decay: 0.16, wrap }),
    pad: (chord, octave, at, duration, gain) => chord.forEach((note) => [0.997, 1.003].forEach((detune) => (
      tone(out, { at, f: frequency(note + octave) * detune, duration, gain, wave: 'saw', softness: 0.6, attack: 0.25, release: 0.35, wrap })))),
    kick: (at, gain) => tone(out, { at, f: 130, to: 45, duration: 0.12, gain, release: 0.08, decay: 0.09, wrap }),
    snare: (at, gain) => {
      noise(out, { at, f: 1800, duration: 0.12, gain: gain * 1.4, decay: 0.05, seed: seed += 1, wrap })
      tone(out, { at, f: 210, to: 160, duration: 0.07, gain, decay: 0.04, wrap })
    },
    hat: (at, gain) => noise(out, { at, f: 3100, duration: 0.03, gain: gain * 2, q: 1.5, decay: 0.015, seed: seed += 1, wrap }),
    crash: (at, gain) => noise(out, { at, f: 3000, duration: 0.8, gain, q: 0.6, decay: 0.3, seed: seed += 1, wrap }),
    drop: (at, f) => tone(out, { at, f, to: f * 1.35, duration: 0.05, gain: 0.07, decay: 0.03, wrap }),
  }
  melody.forEach((notes, index) => {
    const at = index * STEPS * step
    song.bar({ add, chord: CHORDS[chords[index]], at, step, index })
    let position = 0
    for (const { name, steps } of notes) {
      if (name !== '-') tone(out, { ...song.lead, at: at + position * step, f: frequency(name), duration: steps * step * 0.92, wrap })
      position += steps
    }
  })
  echo(out, { ...song.echo, wrap })
  return closeLoop(out)
}

export const SONG_IDS = Object.keys(SONGS)
