import { expect, it, onTestFinished, vi } from 'vitest'
import { GameAudio, MAX_EFFECT_DELAY, MAX_EFFECTS, MUSIC_FADE } from '../GameAudio'
import { DEFAULT_SOUND_SETTINGS } from '../soundSettings'
import { FakeAudioContext } from './fakeAudioContext'

/** Every reference has a file with the same name. "missing" has none, and "404" and "damaged" cannot be used. */
function setUp({ isAllowed = true, held = [] as string[] } = {}) {
  vi.useFakeTimers()
  const context = new FakeAudioContext(isAllowed)
  const waiting = new Map<string, () => void>()
  const requests: string[] = []
  vi.stubGlobal('fetch', async (url: string, { signal }: RequestInit) => {
    requests.push(url)
    if (held.includes(url)) await new Promise<void>((resolve) => { waiting.set(url, resolve) })
    signal?.throwIfAborted()
    return new Response(url, { status: url === '404' ? 404 : 200 })
  })
  const audio = new GameAudio({
    settings: DEFAULT_SOUND_SETTINGS,
    urlOf: (reference) => (reference === 'missing' ? null : reference),
    createContext: () => context as unknown as AudioContext,
  })
  onTestFinished(() => {
    audio.dispose()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  const settle = () => vi.advanceTimersByTimeAsync(0)
  return {
    audio, context, requests, settle,
    /** The end of all fades. */
    fade: () => vi.advanceTimersByTimeAsync(MUSIC_FADE),
    /** Finishes a held download. */
    release: async (url: string) => {
      waiting.get(url)!()
      await settle()
    },
  }
}

function setHidden(isHidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, value: isHidden })
  onTestFinished(() => { Reflect.deleteProperty(document, 'hidden') })
  document.dispatchEvent(new Event('visibilitychange'))
}

it('repeats one song and starts it only once', async () => {
  const { audio, context, settle, fade, requests } = setUp()
  audio.playMusic('village')
  await settle()
  audio.playMusic('village')
  await settle()
  expect(context.names()).toEqual(['village'])
  expect(context.sources[0].loop).toBe(true)

  audio.playMusic('cave')
  await fade()
  expect(context.names()).toEqual(['cave'])
  audio.playMusic(null)
  await fade()
  expect(context.names()).toEqual([])
  audio.playMusic('village')
  await settle()
  expect(requests).toEqual(['village', 'cave'])
})

it('overlaps effects without restarting the music, and replaces the oldest beyond the limit', async () => {
  const { audio, context, settle } = setUp()
  audio.playMusic('village')
  audio.playEffect('first')
  await settle()
  for (let count = 1; count < MAX_EFFECTS; count += 1) audio.playEffect('hit')
  await settle()
  expect(context.names()).toEqual(['village', 'first', ...Array(MAX_EFFECTS - 1).fill('hit')])
  audio.playEffect('last')
  await settle()
  expect(context.names()).toEqual(['village', ...Array(MAX_EFFECTS - 1).fill('hit'), 'last'])
  expect(context.sources[0].isPlaying).toBe(true)

  // Finished effects no longer count.
  context.sources.slice(2).forEach((source) => source.end())
  audio.playEffect('hit')
  await settle()
  expect(context.names()).toEqual(['village', 'hit'])
})

it('TESS-481: fades different songs into each other', async () => {
  const { audio, context, settle, fade } = setUp()
  audio.playMusic('village')
  await settle()
  audio.playMusic('cave')
  await settle()
  expect(context.playing()).toEqual([{ name: 'village', volume: 0 }, { name: 'cave', volume: 0.7 }])
  await fade()
  expect(context.playing()).toEqual([{ name: 'cave', volume: 0.7 }])
})

it('TESS-481: continues a song that still fades out instead of starting it again', async () => {
  const { audio, context, settle, fade } = setUp()
  audio.playMusic('village')
  await settle()
  audio.playMusic('cave')
  await settle()
  audio.playMusic('village')
  await fade()
  expect(context.playing()).toEqual([{ name: 'village', volume: 0.7 }])
  expect(context.sources).toHaveLength(2)
  audio.playMusic(null)
  audio.dispose()
  expect(context.names()).toEqual([])
})

it('drops a song that is loaded after another one was requested', async () => {
  const { audio, context, settle, release } = setUp({ held: ['slow'] })
  audio.playMusic('slow')
  audio.playMusic('cave')
  await settle()
  await release('slow')
  expect(context.names()).toEqual(['cave'])
})

it('plays a song once when it is requested again while it loads', async () => {
  const { audio, context, settle, release } = setUp({ held: ['slow'] })
  audio.playMusic('slow')
  audio.playMusic(null)
  audio.playMusic('slow')
  await settle()
  await release('slow')
  expect(context.names()).toEqual(['slow'])
})

it('drops an effect that is loaded too late, but plays it the next time', async () => {
  const { audio, context, settle, release } = setUp({ held: ['door'] })
  audio.playEffect('door')
  await vi.advanceTimersByTimeAsync(MAX_EFFECT_DELAY + 1)
  await release('door')
  expect(context.names()).toEqual([])
  audio.playEffect('door')
  await settle()
  expect(context.names()).toEqual(['door'])
})

it('uses preloaded effects without another request', async () => {
  const { audio, context, settle, requests } = setUp()
  audio.preloadEffects(['door', 'hit'])
  await settle()
  expect(context.names()).toEqual([])
  audio.playEffect('door')
  await settle()
  expect(context.names()).toEqual(['door'])
  expect(requests).toEqual(['door', 'hit'])
})

it('stays silent for clips that cannot be used, and requests them once', async () => {
  const { audio, context, settle, requests } = setUp()
  for (const reference of ['missing', '404', 'damaged', '404', 'damaged']) {
    audio.playMusic(reference)
    audio.playEffect(reference)
    await settle()
  }
  expect(context.names()).toEqual([])
  expect(requests.toSorted()).toEqual(['404', '404', 'damaged', 'damaged'])
  audio.playMusic('village')
  await settle()
  expect(context.names()).toEqual(['village'])
})

it('mutes at once and has separate volumes', async () => {
  const { audio, context, settle } = setUp()
  audio.playMusic('village')
  audio.playEffect('hit')
  await settle()
  audio.setSettings({ isMuted: false, musicVolume: 0.2, effectVolume: 0.9 })
  expect(context.playing()).toEqual([{ name: 'village', volume: 0.2 }, { name: 'hit', volume: 0.9 }])
  audio.setSettings({ isMuted: true, musicVolume: 0.2, effectVolume: 0.9 })
  expect(context.playing()).toEqual([{ name: 'village', volume: 0 }, { name: 'hit', volume: 0 }])
})

it('holds the sound while the preview is paused or the tab is hidden', async () => {
  const { audio, context, settle } = setUp()
  audio.playMusic('village')
  await settle()
  audio.pause()
  expect(context.state).toBe('suspended')
  setHidden(true)
  audio.resume()
  expect(context.state).toBe('suspended')
  audio.playEffect('hit')
  await settle()
  setHidden(false)
  expect(context.state).toBe('running')
  await settle()
  expect(context.names()).toEqual(['village'])

  // A key during the pause does not start the sound.
  audio.pause()
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }))
  expect(context.state).toBe('suspended')
})

it.each(['pointerdown', 'keydown'])('starts after the first %s if the browser blocks sound', async (type) => {
  const { audio, context, settle } = setUp({ isAllowed: false })
  audio.playMusic('village')
  audio.playEffect('hit')
  await settle()
  expect(context.state).toBe('suspended')
  context.isAllowed = true
  window.dispatchEvent(type === 'keydown' ? new KeyboardEvent(type, { key: 'w' }) : new Event(type))
  expect(context.state).toBe('running')
  await settle()
  // The song waited, but the effect belongs to the past.
  expect(context.names()).toEqual(['village'])
})

it('ends everything when it is disposed, also what still loads', async () => {
  const { audio, context, settle, release } = setUp({ held: ['slow'] })
  audio.playMusic('village')
  audio.playEffect('hit')
  await settle()
  audio.playMusic('slow')
  audio.dispose()
  await release('slow')
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }))
  audio.playMusic('village')
  audio.playEffect('hit')
  await settle()
  expect(context.names()).toEqual([])
  expect(context.state).toBe('closed')
})

it('does nothing without Web Audio', () => {
  const audio = new GameAudio({ settings: DEFAULT_SOUND_SETTINGS, urlOf: (reference) => reference, createContext: () => null })
  expect(() => {
    audio.playEffect('hit')
    audio.pause()
    audio.resume()
    audio.setSettings(DEFAULT_SOUND_SETTINGS)
    audio.dispose()
  }).not.toThrow()
})

it('TESS-487: stops the effects that play or still load, but not the music or later effects', async () => {
  const { audio, context, release, settle } = setUp({ held: ['late'] })
  audio.playMusic('village')
  audio.playEffect('fanfare')
  audio.playEffect('late')
  await settle()
  expect(context.names()).toEqual(['village', 'fanfare'])
  audio.stopEffects()
  audio.playEffect('respawn')
  await release('late')
  expect(context.names()).toEqual(['village', 'respawn'])
})
