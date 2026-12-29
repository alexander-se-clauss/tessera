import type { AudioReference } from '../../model/audioClips'
import type { SoundSettings } from './soundSettings'

/** A further effect replaces the oldest one. */
export const MAX_EFFECTS = 8
/** An effect that takes longer to load (ms) no longer fits to what happens in the game. */
export const MAX_EFFECT_DELAY = 200
/** Decoded music needs much memory: about 20 MB per minute. */
const MAX_LOADED_SONGS = 3
/** How long (ms) a song still plays after another one was requested. */
export const MUSIC_FADE = 1000
/** The volume approaches its target. After five times this (s), less than 1 % is left. */
const FADE_TIME_CONSTANT = MUSIC_FADE / 1000 / 5

type Voice = { reference: AudioReference; source: AudioBufferSourceNode; gain: GainNode }

type GameAudioOptions = {
  settings: SoundSettings
  /** The file of a clip, or null if the clip does not exist. */
  urlOf: (reference: AudioReference) => string | null
  /** Null if the browser has no Web Audio. The game is then silent. */
  createContext?: () => AudioContext | null
}

function createBrowserContext(): AudioContext | null {
  try {
    return new AudioContext()
  } catch {
    return null
  }
}

/**
 * The sound of one run of the preview: one song that repeats, and effects that can overlap. It knows neither the rules of
 * the game nor React. No method waits or throws, so sound can never hold up the game.
 */
export class GameAudio {
  private readonly context: AudioContext | null
  private readonly urlOf: GameAudioOptions['urlOf']
  private readonly loading = new AbortController()
  private readonly musicGain: GainNode | null = null
  private readonly effectGain: GainNode | null = null
  /** Null for a file that cannot be loaded or decoded. It is not requested again. */
  private readonly songs = new Map<AudioReference, Promise<AudioBuffer | null>>()
  private readonly effects = new Map<AudioReference, Promise<AudioBuffer | null>>()
  /** What should play, also while it still loads. */
  private song: AudioReference | null = null
  private voice: Voice | null = null
  /** Earlier songs that still fade out, with the timer that ends them. */
  private readonly fading = new Map<Voice, ReturnType<typeof setTimeout>>()
  /** From the oldest to the newest. */
  private effectSources: AudioBufferSourceNode[] = []
  /** Changes when all effects are stopped, so that the ones that still load do not start any more. */
  private effectRun = 0
  private isPaused = false
  private isDisposed = false

  constructor({ settings, urlOf, createContext = createBrowserContext }: GameAudioOptions) {
    this.urlOf = urlOf
    this.context = createContext()
    if (!this.context) return
    this.musicGain = this.context.createGain()
    this.musicGain.connect(this.context.destination)
    this.effectGain = this.context.createGain()
    this.effectGain.connect(this.context.destination)
    this.setSettings(settings)
    document.addEventListener('visibilitychange', this.updateContext)
    // Browsers allow sound only after the user did something, and some take it back later.
    window.addEventListener('pointerdown', this.updateContext, { capture: true })
    window.addEventListener('keydown', this.updateContext, { capture: true })
    this.updateContext()
  }

  setSettings({ isMuted, musicVolume, effectVolume }: SoundSettings): void {
    if (this.isDisposed || !this.musicGain || !this.effectGain) return
    this.musicGain.gain.value = isMuted ? 0 : musicVolume
    this.effectGain.gain.value = isMuted ? 0 : effectVolume
  }

  /**
   * Repeats a song until the next call, and null ends the music. The same song goes on where it is, also if it was already
   * fading out. Different songs fade into each other.
   */
  playMusic(reference: AudioReference | null): void {
    if (this.isDisposed || reference === this.song) return
    this.song = reference
    this.fadeOut()
    if (reference === null || this.fadeInAgain(reference)) return
    void this.load(this.songs, reference).then((buffer) => {
      // Another song was requested in the meantime.
      if (!buffer || this.isDisposed || this.song !== reference || this.voice) return
      this.startSong(reference, buffer)
    })
    this.forgetOldSongs()
  }

  /** Plays an effect once, or nothing while the sound is paused or not allowed yet. */
  playEffect(reference: AudioReference): void {
    if (!this.canPlayEffect()) return
    const requestedAt = performance.now()
    const { effectRun } = this
    void this.load(this.effects, reference).then((buffer) => {
      if (!buffer || effectRun !== this.effectRun || !this.canPlayEffect() || performance.now() - requestedAt > MAX_EFFECT_DELAY) return
      if (this.effectSources.length >= MAX_EFFECTS) stop(this.effectSources.shift())
      const source = this.start(buffer, this.effectGain)
      if (!source) return
      this.effectSources.push(source)
      source.onended = () => { this.effectSources = this.effectSources.filter((candidate) => candidate !== source) }
    })
  }

  stopEffects(): void {
    this.effectRun += 1
    this.effectSources.forEach(stop)
    this.effectSources = []
  }

  /** Loads effects before they are needed, so that the first one is not too late. */
  preloadEffects(references: Iterable<AudioReference>): void {
    if (this.isDisposed) return
    for (const reference of references) void this.load(this.effects, reference)
  }

  /** Holds the music and the running effects. They go on after `resume`. */
  pause(): void {
    this.isPaused = true
    this.updateContext()
  }

  resume(): void {
    this.isPaused = false
    this.updateContext()
  }

  /** Ends all sound for good. */
  dispose(): void {
    if (this.isDisposed) return
    this.isDisposed = true
    this.loading.abort()
    document.removeEventListener('visibilitychange', this.updateContext)
    window.removeEventListener('pointerdown', this.updateContext, { capture: true })
    window.removeEventListener('keydown', this.updateContext, { capture: true })
    this.fading.forEach((timer, voice) => { clearTimeout(timer); stopVoice(voice) })
    this.fading.clear()
    if (this.voice) stopVoice(this.voice)
    this.voice = null
    this.effectSources.forEach(stop)
    this.effectSources = []
    this.songs.clear()
    this.effects.clear()
    this.context?.close().catch(() => {})
  }

  /** The preview can be paused in a hidden tab, so sound only goes on without any of both. */
  private readonly updateContext = (): void => {
    if (!this.context || this.isDisposed) return
    const isHeld = this.isPaused || document.hidden
    // Without a permission, `resume` stays pending. The next key or click tries it again.
    if (isHeld) this.context.suspend().catch(() => {})
    else if (this.context.state !== 'running') this.context.resume().catch(() => {})
  }

  private canPlayEffect(): boolean {
    // Effects from before the permission would otherwise all start together.
    return !this.isDisposed && !this.isPaused && !document.hidden && this.context?.state === 'running'
  }

  private load(cache: Map<AudioReference, Promise<AudioBuffer | null>>, reference: AudioReference): Promise<AudioBuffer | null> {
    const known = cache.get(reference)
    // Moves it to the end, as the last one that was used.
    if (known) cache.delete(reference)
    const buffer = known ?? this.fetchBuffer(reference)
    cache.set(reference, buffer)
    return buffer
  }

  private async fetchBuffer(reference: AudioReference): Promise<AudioBuffer | null> {
    try {
      const url = this.urlOf(reference)
      if (!url || !this.context) return null
      const response = await fetch(url, { signal: this.loading.signal })
      return response.ok ? await this.context.decodeAudioData(await response.arrayBuffer()) : null
    } catch {
      return null
    }
  }

  private start(buffer: AudioBuffer, output: AudioNode | null): AudioBufferSourceNode | null {
    if (!this.context || !output) return null
    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.connect(output)
    source.start()
    return source
  }

  private startSong(reference: AudioReference, buffer: AudioBuffer): void {
    if (!this.context || !this.musicGain) return
    const gain = this.context.createGain()
    gain.connect(this.musicGain)
    const source = this.start(buffer, gain)
    if (!source) return
    source.loop = true
    this.voice = { reference, source, gain }
    // After silence, a song begins as it was recorded.
    if (this.fading.size === 0) return
    gain.gain.value = 0
    this.fade(this.voice, 1)
  }

  private fadeOut(): void {
    const { voice } = this
    if (!voice) return
    this.voice = null
    this.fade(voice, 0)
    this.fading.set(voice, setTimeout(() => {
      this.fading.delete(voice)
      stopVoice(voice)
    }, MUSIC_FADE))
  }

  private fadeInAgain(reference: AudioReference): boolean {
    for (const [voice, timer] of this.fading) {
      if (voice.reference !== reference) continue
      clearTimeout(timer)
      this.fading.delete(voice)
      this.fade(voice, 1)
      this.voice = voice
      return true
    }
    return false
  }

  /** Starts at the current volume, also in the middle of another fade. */
  private fade({ gain }: Voice, volume: number): void {
    gain.gain.setTargetAtTime(volume, this.context!.currentTime, FADE_TIME_CONSTANT)
  }

  private forgetOldSongs(): void {
    for (const reference of [...this.songs.keys()].slice(0, -MAX_LOADED_SONGS)) this.songs.delete(reference)
  }
}

function stop(source: AudioBufferSourceNode | null | undefined): void {
  source?.stop()
  source?.disconnect()
}

function stopVoice({ source, gain }: Voice): void {
  stop(source)
  gain.disconnect()
}
