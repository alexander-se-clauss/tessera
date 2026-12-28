import type { AudioReference } from '../../model/audioClips'
import { type ProjectSounds, resolveSound, SOUND_OFF, type SoundChoice, type SoundCue } from '../../model/soundCues'
import type { SoundAction } from '../../model/soundEvent'
import type { Fight, GameSounds } from '../engine/types'

type SoundtrackOptions = {
  sounds: ProjectSounds
  audio: { playMusic: (reference: AudioReference | null) => void; playEffect: (reference: AudioReference) => void }
}

/**
 * Decides which music plays: the one of a sound event, then of a boss, of another enemy, and of the area. Each of them
 * stays known while another one plays, so that it continues afterwards.
 */
export class GameSoundtrack implements GameSounds {
  private readonly options: SoundtrackOptions
  private area: AudioReference | null = null
  private fights: readonly Fight[] = []
  /** Null without an override. */
  private scripted: SoundChoice | null = null

  constructor(options: SoundtrackOptions) {
    this.options = options
  }

  /** The player has arrived on a map. What happened on the last one no longer counts. */
  enterMap(area: AudioReference | null): void {
    this.area = area
    this.reset()
  }

  reset(): void {
    this.fights = []
    this.scripted = null
    this.playMusic()
  }

  changeFights(fights: readonly Fight[]): void {
    this.fights = fights
    this.playMusic()
  }

  play(cue: SoundCue, own?: ProjectSounds | null): void {
    const clip = resolveSound(this.options.sounds, cue, own?.[cue])
    if (clip) this.options.audio.playEffect(clip)
  }

  run(action: SoundAction): void {
    if (action.action === 'effect') {
      this.options.audio.playEffect(action.clip)
      return
    }
    this.scripted = action.action === 'music' ? action.clip : null
    this.playMusic()
  }

  private playMusic(): void {
    this.options.audio.playMusic(this.current())
  }

  private current(): AudioReference | null {
    if (this.scripted) return this.scripted === SOUND_OFF ? null : this.scripted
    return this.fightMusic(true) ?? this.fightMusic(false) ?? this.area
  }

  /** Of the enemy that has fought the longest. One without music does not change what plays. */
  private fightMusic(ofBoss: boolean): AudioReference | null {
    for (const { isBoss, music } of this.fights) {
      const song = isBoss === ofBoss ? resolveSound(this.options.sounds, isBoss ? 'bossMusic' : 'battleMusic', music) : null
      if (song) return song
    }
    return null
  }
}
