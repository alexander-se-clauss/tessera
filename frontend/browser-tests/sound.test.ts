import { readdirSync, readFileSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
import { BUNDLED_CLIPS, MAX_MEGABYTES } from '../src/features/editor/model/audioClips'
import { SOUND_PACK } from '../src/features/editor/model/soundPack'
import { startChrome, type Chrome, type Page } from './chrome'
import { startServer } from './server'

const SCREENSHOTS = process.env.BROWSER_TEST_SCREENSHOTS

let server: Awaited<ReturnType<typeof startServer>>
let chrome: Chrome
beforeAll(async () => {
  server = await startServer()
  chrome = await startChrome()
})
afterAll(async () => {
  await chrome?.stop()
  await server?.stop()
})

async function openEditor() {
  const page = await chrome.openPage(server.url('/dashboard'), { width: 1440, height: 900 })
  onTestFinished(async () => { await page.close() })
  await page.findElement('[data-cx="0"][data-cy="0"]')
  await page.settle()
  return page
}

/** As text, because Vitest would replace `import` in a function. */
const START_SOUND = `(async () => {
  const { GameAudio } = await import('/src/features/editor/preview/audio/GameAudio.ts')
  const rate = 8000, samples = rate
  const file = new DataView(new ArrayBuffer(44 + samples * 2))
  const text = (at, value) => [...value].forEach((letter, index) => file.setUint8(at + index, letter.charCodeAt(0)))
  text(0, 'RIFF'); file.setUint32(4, 36 + samples * 2, true); text(8, 'WAVEfmt '); file.setUint32(16, 16, true)
  file.setUint16(20, 1, true); file.setUint16(22, 1, true); file.setUint32(24, rate, true); file.setUint32(28, rate * 2, true)
  file.setUint16(32, 2, true); file.setUint16(34, 16, true); text(36, 'data'); file.setUint32(40, samples * 2, true)
  for (let index = 0; index < samples; index += 1) file.setInt16(44 + index * 2, Math.sin(index / 4) * 8000, true)
  window.fetch = async () => new Response(file.buffer)

  const context = new AudioContext()
  const analyser = context.createAnalyser()
  const createGain = context.createGain.bind(context)
  // Listens to everything behind the volumes, which are created first.
  let volumes = 0
  context.createGain = () => { const gain = createGain(); if (volumes++ < 2) gain.connect(analyser); return gain }
  const settings = { isMuted: false, musicVolume: 1, effectVolume: 1 }
  const audio = new GameAudio({ settings, urlOf: () => '/song.wav', createContext: () => context })
  audio.playMusic('custom:song')
  window.sound = {
    play: (reference) => audio.playMusic(reference),
    mute: (isMuted) => audio.setSettings({ ...settings, isMuted }),
    dispose: () => audio.dispose(),
    read: () => {
      const wave = new Float32Array(analyser.fftSize)
      analyser.getFloatTimeDomainData(wave)
      return { state: context.state, isAudible: wave.some((value) => Math.abs(value) > 0.01) }
    },
  }
})()`

type Sound = { play: (reference: string | null) => void; mute: (isMuted: boolean) => void; dispose: () => void; read: () => { state: string; isAudible: boolean } }

const read = (page: Page) => page.evaluate(() => (window as unknown as { sound: Sound }).sound.read())
const waitForSound = (page: Page, isAudible: boolean) => page.waitFor(isAudible ? 'sound' : 'silence', async () => (await read(page)).isAudible === isAudible)

test('TESS-479: blocked music starts with the first key, repeats and can be muted', async () => {
  const page = await openEditor()
  const { exceptionDetails } = await page.send('Runtime.evaluate', { expression: START_SOUND, awaitPromise: true })
  expect(exceptionDetails).toBeUndefined()
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(await read(page)).toEqual({ state: 'suspended', isAudible: false })

  await page.press('x')
  await waitForSound(page, true)
  // The file is one second long.
  await new Promise((resolve) => setTimeout(resolve, 1500))
  await waitForSound(page, true)

  await page.evaluate(() => (window as unknown as { sound: Sound }).sound.mute(true))
  await waitForSound(page, false)
  await page.evaluate(() => (window as unknown as { sound: Sound }).sound.mute(false))
  await waitForSound(page, true)
  await page.evaluate(() => (window as unknown as { sound: Sound }).sound.dispose())
  await page.waitFor('the end of the sound', async () => (await read(page)).state === 'closed')
})

test('TESS-481: another song replaces the first one, and the music fades to silence', async () => {
  const page = await openEditor()
  await page.send('Runtime.evaluate', { expression: START_SOUND, awaitPromise: true })
  await page.press('x')
  await waitForSound(page, true)
  await page.evaluate(() => (window as unknown as { sound: Sound }).sound.play('custom:other'))
  // Longer than the fade, so that only the new song is left.
  await new Promise((resolve) => setTimeout(resolve, 1500))
  await waitForSound(page, true)
  await page.evaluate(() => (window as unknown as { sound: Sound }).sound.play(null))
  await waitForSound(page, false)
  await new Promise((resolve) => setTimeout(resolve, 1500))
  expect(await read(page)).toEqual({ state: 'running', isAudible: false })
})

test('TESS-479: the bar of the preview has working sound controls', async () => {
  const page = await openEditor()
  await page.click('button', 'Play')
  await page.findElement('canvas:focus')
  await page.find('slider', 'Music volume')
  await page.find('slider', 'Effects volume')
  await page.click('button', 'Mute')
  expect(await page.evaluate(() => document.querySelector('[aria-label="Mute"]')?.getAttribute('aria-pressed'))).toBe('true')
  await page.findElement('canvas:focus')
  if (SCREENSHOTS) {
    await mkdir(SCREENSHOTS, { recursive: true })
    await writeFile(join(SCREENSHOTS, 'preview sound controls.png'), await page.screenshot())
  }
})

/** What most computers use. The browser converts every file to the rate of the output. */
const RATE = 48000

const FOLDER = fileURLToPath(new URL('../public/sounds', import.meta.url))

/** From the header that every FLAC file has. */
function readFile(id: string) {
  const file = readFileSync(`${FOLDER}/${id}.flac`)
  const rate = file.readUIntBE(18, 3) >> 4
  return { type: file.toString('latin1', 0, 4), rate, duration: file.readUInt32BE(22) / rate, content: file.toString('base64', 26, 42), megabytes: file.length / 1024 ** 2 }
}

test('TESS-488: every included sound has a file, and there are no others', () => {
  expect(readdirSync(FOLDER).filter((name) => name.endsWith('.flac')).sort()).toEqual(SOUND_PACK.map(({ id }) => `${id}.flac`).sort())
  expect(BUNDLED_CLIPS.find(({ name }) => name === 'Boss battle')).toEqual({
    reference: 'bundled:boss-battle', name: 'Boss battle', kind: 'music', audioUrl: '/sounds/boss-battle.flac',
  })
  const { rate, duration } = readFile('village')
  expect([rate, duration]).toEqual([22050, 40])
})

test('TESS-488: the files are different, keep the limits for uploads, and only songs are long', () => {
  const files = SOUND_PACK.map(({ id, kind }) => ({ id, kind, ...readFile(id) }))
  expect(new Set(files.map(({ content }) => content)).size).toBe(files.length)
  expect(files.filter(({ type, kind, megabytes, duration }) => (
    type !== 'fLaC' || megabytes > MAX_MEGABYTES[kind] || (kind === 'music' ? duration < 30 : duration > 5)
  ))).toEqual([])
})

/** Runs code in the page. As text, because Vitest would change `import` and names of functions. */
async function run<Result>(body: string): Promise<Result> {
  // Not the app, because it answers all requests itself.
  const page = await chrome.openPage(new URL('/favicon.svg', server.url('/')).href, { width: 800, height: 600 })
  onTestFinished(async () => { await page.close() })
  const { result, exceptionDetails } = await page.send('Runtime.evaluate', {
    awaitPromise: true, returnByValue: true,
    expression: `(async () => {
      const load = async (id) => new OfflineAudioContext(1, 1, ${RATE}).decodeAudioData(await (await fetch('/sounds/' + id + '.flac')).arrayBuffer())
      const peakOf = (samples) => samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0)
      ${body}
    })()`,
  })
  expect(exceptionDetails).toBeUndefined()
  return (result as { value: Result }).value
}

test('TESS-488: Chrome decodes every included sound, and none is silent or too loud', async () => {
  const sounds = await run<Array<{ id: string; duration: number; peak: number }>>(`
    const sounds = []
    for (const id of ${JSON.stringify(SOUND_PACK.map(({ id }) => id))}) {
      const buffer = await load(id)
      sounds.push({ id, duration: buffer.duration, peak: peakOf(buffer.getChannelData(0)) })
    }
    return sounds`)
  expect(sounds).toHaveLength(SOUND_PACK.length)
  expect(sounds.filter(({ duration, peak }) => duration < 0.05 || peak < 0.08 || peak > 0.65)).toEqual([])
})

test('TESS-488: the songs repeat twice without a click or a gap', async () => {
  const songs = await run<Array<{ id: string; click: number; usual: number; level: number }>>(`
    const songs = []
    for (const id of ${JSON.stringify(SOUND_PACK.filter(({ kind }) => kind === 'music').map(({ id }) => id))}) {
      const buffer = await load(id)
      const context = new OfflineAudioContext(1, Math.round(buffer.length * 2.1), ${RATE})
      const source = context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.connect(context.destination)
      source.start()
      const samples = (await context.startRendering()).getChannelData(0)
      // A click is a sudden change of direction.
      const bend = (index) => Math.abs(samples[index - 1] - 2 * samples[index] + samples[index + 1])
      let usual = 0
      for (let index = 1000; index < buffer.length - 1000; index += 1) usual = Math.max(usual, bend(index))
      let click = 0
      let level = 1
      for (const seam of [buffer.length, buffer.length * 2]) {
        for (let index = seam - 100; index < seam + 100; index += 1) click = Math.max(click, bend(index))
        // 10 ms on both sides.
        for (const start of [seam - 480, seam]) level = Math.min(level, Math.sqrt(samples.slice(start, start + 480).reduce((sum, sample) => sum + sample ** 2, 0) / 480))
      }
      songs.push({ id, click, usual, level })
    }
    return songs`)
  expect(songs).toHaveLength(5)
  expect(songs.filter(({ click, usual, level }) => click > usual || level < 0.003)).toEqual([])
})

test('TESS-488: many effects over the loudest music do not clip', async () => {
  const peaks = await run<number[]>(`
    const mix = async (songId, ids, gap) => {
      const context = new OfflineAudioContext(1, ${RATE} * 12, ${RATE})
      const play = (buffer, at, end) => {
        const source = context.createBufferSource()
        source.buffer = buffer
        source.connect(context.destination)
        source.start(at)
        if (end) source.stop(end)
      }
      play(await load(songId), 0)
      const effects = await Promise.all(ids.map(load))
      // No more than eight at once, as in the game.
      for (let index = 0; index * gap < 12; index += 1) play(effects[index % effects.length], index * gap, (index + 8) * gap)
      return peakOf((await context.startRendering()).getChannelData(0))
    }
    return [
      await mix('overworld', ['rupee', 'key', 'heart', 'item-pickup'], 0.12),
      await mix('battle', ['sword-swing', 'enemy-hit', 'footstep', 'enemy-attack', 'player-hurt', 'enemy-defeat'], 0.1),
      await mix('boss-battle', ['sword-swing', 'shield-block', 'wall-strike', 'break', 'enemy-hit'], 0.1),
      await mix('village', ['menu-move'], 0.06),
    ]`)
  expect(peaks.filter((peak) => peak >= 1)).toEqual([])
})
