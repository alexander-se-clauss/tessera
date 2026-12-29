/**
 * Renders the sound pack of the editor to `frontend/public/sounds`.
 *
 *   node scripts/sound-pack/render.mjs [id…]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EFFECT_IDS, renderEffect } from './effects.mjs'
import { toFlac } from './flac.mjs'
import { renderSong, SONG_IDS } from './songs.mjs'
import { measure, RATE, scale } from './synth.mjs'

const TARGET = fileURLToPath(new URL('../../frontend/public/sounds', import.meta.url))
/** The average level of a song. Effects must be heard over it. */
const SONG_LEVEL = 0.075
/** Leaves room for several effects together with a song. The game has no limiter. */
const HIGHEST_PEAK = 0.5

const all = [...SONG_IDS, ...EFFECT_IDS]
const wanted = process.argv.slice(2)
const unknown = wanted.filter((id) => !all.includes(id))
if (unknown.length > 0) throw new Error(`Unknown sounds: ${unknown.join(', ')}`)

mkdirSync(TARGET, { recursive: true })
for (const id of wanted.length > 0 ? wanted : all) {
  const isSong = SONG_IDS.includes(id)
  const { samples, loudness } = isSong ? { samples: renderSong(id) } : renderEffect(id)
  const raw = measure(samples)
  const factor = Math.min(isSong ? SONG_LEVEL / raw.average : loudness / raw.loudest, HIGHEST_PEAK / raw.peak)
  const levelled = scale(samples, factor)
  const file = toFlac(levelled, RATE)
  writeFileSync(join(TARGET, `${id}.flac`), file)
  const { peak, loudest, average } = measure(levelled)
  console.log([id.padEnd(16), `${(samples.length / RATE).toFixed(2)} s`, `peak ${peak.toFixed(2)}`, `loudest ${loudest.toFixed(3)}`, `average ${average.toFixed(3)}`, `${Math.ceil(file.length / 1024)} KB`].join('  '))
}
