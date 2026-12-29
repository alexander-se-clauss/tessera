/** The effects as settings of the synthesizer. All of them were made for this pack. */
import { echo, frequency, noise, RATE, tone } from './synth.mjs'

const METAL = [[1, 1], [2.32, 0.6, 1.4], [3.85, 0.4, 2], [5.13, 0.25, 3]]
const BELL = [[1, 1], [2, 0.35, 1.5], [3.01, 0.2, 2.5]]

/** Notes one after another. */
const melody = (out, notes, gap, settings) => notes.forEach((note, index) => tone(out, { at: index * gap, f: frequency(note), duration: gap, ...settings }))
const chord = (out, notes, settings) => notes.forEach((note) => tone(out, { f: frequency(note), ...settings }))

/**
 * `loudness` is the average level of the loudest 50 ms. What is heard all the time is quiet, and rare and important sounds
 * are loud.
 */
const QUIET = 0.05
const SOFT = 0.085
const NORMAL = 0.13
const STRONG = 0.17

const EFFECTS = {
  // Combat
  'sword-swing': { length: 0.24, loudness: SOFT, render: (out) => noise(out, { f: 700, to: 2600, duration: 0.17, q: 2.2, attack: 0.05, release: 0.06 }) },
  'enemy-attack': { length: 0.32, loudness: SOFT, render: (out) => {
    tone(out, { f: 170, to: 95, duration: 0.22, wave: 'saw', softness: 0.2, attack: 0.03, release: 0.08, gain: 0.7 })
    noise(out, { f: 1300, to: 500, duration: 0.2, q: 1.5, attack: 0.04, release: 0.07 })
  } },
  'wall-strike': { length: 0.22, loudness: NORMAL, render: (out) => {
    tone(out, { f: 1250, duration: 0.18, decay: 0.035, partials: METAL, gain: 0.6 })
    noise(out, { f: 900, duration: 0.08, decay: 0.02, gain: 1.4 })
  } },
  'shield-block': { length: 0.42, loudness: NORMAL, render: (out) => {
    tone(out, { f: 520, duration: 0.38, decay: 0.11, partials: METAL })
    noise(out, { f: 2600, duration: 0.03, decay: 0.01 })
  } },
  'enemy-hit': { length: 0.2, loudness: STRONG, render: (out) => {
    tone(out, { f: 420, to: 130, duration: 0.12, wave: 'square', decay: 0.07 })
    noise(out, { f: 1500, to: 500, duration: 0.1, decay: 0.03, gain: 1.6 })
  } },
  'enemy-defeat': { length: 0.62, loudness: STRONG, render: (out) => {
    tone(out, { f: 620, to: 70, duration: 0.42, wave: 'square', softness: 0.2, decay: 0.25, gain: 0.7 })
    noise(out, { at: 0.08, f: 2400, to: 250, duration: 0.45, decay: 0.16, gain: 1.6 })
  } },
  'player-hurt': { length: 0.36, loudness: STRONG, render: (out) => {
    ;[0, 0.11].forEach((at) => tone(out, { at, f: 330, to: 190, duration: 0.1, wave: 'saw', softness: 0.1, decay: 0.12 }))
    noise(out, { f: 700, duration: 0.05, decay: 0.02 })
  } },

  // Items
  rupee: { length: 0.42, loudness: NORMAL, render: (out) => melody(out, ['B5', 'F#6'], 0.06, { duration: 0.32, decay: 0.09, wave: 'triangle' }) },
  key: { length: 0.55, loudness: NORMAL, render: (out) => {
    ;[[0, 1850], [0.07, 2200], [0.13, 1700], [0.21, 2450]].forEach(([at, f]) => tone(out, { at, f, duration: 0.3, decay: 0.07, partials: METAL }))
  } },
  heart: { length: 0.5, loudness: NORMAL, render: (out) => melody(out, ['F5', 'A5', 'C6'], 0.085, { duration: 0.26, decay: 0.15, wave: 'flute', attack: 0.012 }) },
  'item-pickup': { length: 0.5, loudness: NORMAL, render: (out) => melody(out, ['G5', 'C6', 'E6'], 0.07, { duration: 0.3, decay: 0.12, wave: 'square', softness: 0.6 }) },
  treasure: { length: 1.7, loudness: STRONG, render: (out) => {
    melody(out, ['C5', 'E5', 'A5', 'G5'], 0.13, { wave: 'pulse', softness: 0.3, release: 0.04 })
    chord(out, ['C5', 'E5', 'G5', 'D6'], { at: 0.54, duration: 0.8, release: 0.25, decay: 0.6, wave: 'pulse', softness: 0.4, gain: 0.45 })
    echo(out, { delay: 0.16, feedback: 0.3, mix: 0.25 })
  } },
  'item-use': { length: 0.4, loudness: NORMAL, render: (out) => tone(out, { f: 420, to: 1150, duration: 0.24, wave: 'flute', decay: 0.2, vibrato: 0.02, release: 0.1 }) },

  // World
  footstep: { length: 0.1, loudness: QUIET, render: (out) => {
    noise(out, { f: 480, to: 260, duration: 0.05, decay: 0.018, gain: 2 })
    tone(out, { f: 120, to: 75, duration: 0.04, decay: 0.02, gain: 0.5 })
  } },
  bump: { length: 0.16, loudness: SOFT, render: (out) => tone(out, { f: 150, to: 70, duration: 0.09, decay: 0.05, wave: 'triangle' }) },
  chest: { length: 0.62, loudness: NORMAL, render: (out) => {
    // The creaking lid, then the stop.
    for (let index = 0; index < 9; index += 1) tone(out, { at: index * 0.038, f: 230 + index * 24, duration: 0.026, wave: 'saw', softness: 0.3, decay: 0.02, gain: 0.6 })
    tone(out, { at: 0.38, f: 190, to: 95, duration: 0.12, decay: 0.06 })
    noise(out, { at: 0.38, f: 800, duration: 0.06, decay: 0.02 })
  } },
  locked: { length: 0.3, loudness: NORMAL, render: (out) => [0, 0.11].forEach((at) => {
    tone(out, { at, f: 310, duration: 0.09, decay: 0.03, partials: METAL })
    noise(out, { at, f: 600, duration: 0.05, decay: 0.02 })
  }) },
  unlock: { length: 0.5, loudness: NORMAL, render: (out) => {
    noise(out, { f: 2200, duration: 0.03, decay: 0.01, gain: 1.4 })
    tone(out, { at: 0.1, f: 480, duration: 0.09, decay: 0.03, partials: METAL })
    tone(out, { at: 0.2, f: 960, duration: 0.25, decay: 0.08, partials: METAL })
  } },
  door: { length: 0.6, loudness: NORMAL, render: (out) => {
    noise(out, { f: 260, to: 420, duration: 0.36, q: 1.6, attack: 0.06, release: 0.05 })
    tone(out, { at: 0.38, f: 110, to: 60, duration: 0.14, decay: 0.07, gain: 1.2 })
  } },
  switch: { length: 0.2, loudness: NORMAL, render: (out) => {
    noise(out, { f: 2600, duration: 0.02, decay: 0.007, gain: 1.5 })
    tone(out, { at: 0.05, f: 740, to: 620, duration: 0.1, decay: 0.035, wave: 'square', softness: 0.3 })
  } },
  'block-push': { length: 0.46, loudness: SOFT, render: (out) => {
    noise(out, { f: 240, duration: 0.36, q: 1.1, attack: 0.05, release: 0.08 })
    noise(out, { f: 900, to: 650, duration: 0.34, attack: 0.05, release: 0.08, gain: 0.25, seed: 5 })
  } },
  break: { length: 0.5, loudness: STRONG, render: (out) => {
    noise(out, { f: 1700, to: 500, duration: 0.2, decay: 0.05, gain: 1.6 })
    ;[[0.05, 1300], [0.1, 900], [0.17, 1500], [0.25, 750]].forEach(([at, f], index) => noise(out, { at, f, q: 5, duration: 0.1, decay: 0.025, gain: 0.8, seed: index + 2 }))
  } },
  warp: { length: 0.95, loudness: NORMAL, render: (out) => {
    tone(out, { f: 260, to: 1400, duration: 0.6, wave: 'flute', vibrato: 0.05, attack: 0.08, release: 0.15 })
    tone(out, { at: 0.06, f: 390, to: 2100, duration: 0.6, attack: 0.08, release: 0.15, gain: 0.35 })
    echo(out, { delay: 0.09, feedback: 0.45, mix: 0.4 })
  } },
  checkpoint: { length: 1.2, loudness: NORMAL, render: (out) => {
    melody(out, ['D5', 'A5', 'D6'], 0.14, { duration: 0.75, release: 0.15, decay: 0.3, partials: BELL })
  } },

  // Menus
  'menu-open': { length: 0.2, loudness: SOFT, render: (out) => melody(out, ['E5', 'B5'], 0.05, { duration: 0.1, decay: 0.05, wave: 'triangle' }) },
  'menu-close': { length: 0.2, loudness: SOFT, render: (out) => melody(out, ['B5', 'E5'], 0.05, { duration: 0.1, decay: 0.05, wave: 'triangle' }) },
  'menu-move': { length: 0.07, loudness: QUIET, render: (out) => tone(out, { f: 880, duration: 0.035, decay: 0.02, wave: 'triangle' }) },
  equip: { length: 0.3, loudness: SOFT, render: (out) => {
    noise(out, { f: 1900, duration: 0.04, decay: 0.015 })
    tone(out, { at: 0.03, f: 1050, duration: 0.2, decay: 0.05, partials: METAL, gain: 0.8 })
  } },
  confirm: { length: 0.24, loudness: SOFT, render: (out) => melody(out, ['A5', 'E6'], 0.06, { duration: 0.13, decay: 0.06, wave: 'square', softness: 0.8 }) },
  cancel: { length: 0.22, loudness: SOFT, render: (out) => melody(out, ['E5', 'A4'], 0.06, { duration: 0.12, decay: 0.05, wave: 'square', softness: 0.8 }) },
  unavailable: { length: 0.26, loudness: SOFT, render: (out) => [0, 0.1].forEach((at) => tone(out, { at, f: 155, duration: 0.07, wave: 'square', softness: 0.2 })) },
  'dialog-next': { length: 0.1, loudness: QUIET, render: (out) => tone(out, { f: 620, to: 740, duration: 0.05, decay: 0.03, wave: 'triangle' }) },

  // Outcomes
  'player-death': { length: 1.3, loudness: STRONG, render: (out) => {
    melody(out, ['A4', 'F4', 'D4', 'Bb3'], 0.16, { wave: 'pulse', softness: 0.4, release: 0.04 })
    tone(out, { at: 0.64, f: 175, to: 55, duration: 0.5, wave: 'triangle', decay: 0.4, release: 0.12, gain: 1.4 })
  } },
  'game-over': { length: 4.2, loudness: NORMAL, render: (out) => {
    ;[['E5', 0, 0.5], ['D5', 0.5, 0.5], ['B4', 1, 0.5], ['C5', 1.5, 0.75], ['A4', 2.25, 1.1]].forEach(([note, at, duration]) => (
      tone(out, { at, f: frequency(note), duration, wave: 'flute', vibrato: 0.005, attack: 0.03, release: 0.12 })))
    chord(out, ['A3', 'C4', 'E4'], { duration: 1.4, wave: 'saw', softness: 0.8, attack: 0.1, release: 0.2, gain: 0.2 })
    chord(out, ['F3', 'A3', 'C4'], { at: 1.5, duration: 0.7, wave: 'saw', softness: 0.8, attack: 0.06, release: 0.15, gain: 0.2 })
    chord(out, ['A2', 'E3', 'C4'], { at: 2.25, duration: 1.1, wave: 'saw', softness: 0.8, attack: 0.06, release: 0.4, gain: 0.2 })
    echo(out, { delay: 0.3, feedback: 0.35, mix: 0.25 })
  } },
  respawn: { length: 0.95, loudness: NORMAL, render: (out) => {
    melody(out, ['D5', 'F#5', 'A5', 'E6'], 0.09, { duration: 0.42, decay: 0.2, partials: BELL })
    noise(out, { f: 1200, to: 3000, duration: 0.4, q: 2, attack: 0.25, release: 0.15, gain: 0.25 })
  } },
  victory: { length: 4.6, loudness: STRONG, render: (out) => {
    const brass = { wave: 'saw', softness: 0.25, attack: 0.012, release: 0.05 }
    ;[['G4', 0, 0.16], ['C5', 0.2, 0.16], ['E5', 0.4, 0.16], ['A5', 0.6, 0.4], ['F5', 1.05, 0.16], ['G5', 1.25, 0.16], ['A5', 1.45, 0.16], ['B5', 1.65, 0.36], ['D6', 2.05, 0.18], ['C6', 2.3, 1.5]]
      .forEach(([note, at, duration]) => tone(out, { ...brass, at, f: frequency(note), duration, vibrato: 0.004 }))
    ;[[['C4', 'E4', 'G4'], 0, 0.55], [['F3', 'A3', 'C4'], 0.6, 0.6], [['G3', 'B3', 'D4'], 1.25, 0.95], [['C3', 'G3', 'E4', 'G4'], 2.3, 1.5]]
      .forEach(([notes, at, duration]) => chord(out, notes, { ...brass, softness: 0.6, at, duration, gain: 0.32 }))
    ;[0, 0.6, 1.25, 1.65, 2.3].forEach((at) => tone(out, { at, f: 130, to: 50, duration: 0.14, decay: 0.09, gain: 0.8 }))
    echo(out, { delay: 0.22, feedback: 0.3, mix: 0.2 })
  } },
}

export const EFFECT_IDS = Object.keys(EFFECTS)

export function renderEffect(id) {
  const { length, loudness, render } = EFFECTS[id]
  const out = new Float64Array(Math.round(length * RATE))
  render(out)
  // The end must reach silence, or it would click.
  const fade = Math.min(out.length, Math.round(0.01 * RATE))
  for (let index = 0; index < fade; index += 1) out[out.length - 1 - index] *= index / fade
  return { samples: out, loudness }
}
