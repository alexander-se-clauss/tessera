import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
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
