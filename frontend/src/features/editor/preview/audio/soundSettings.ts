/** What the listener chose in the preview. Volumes are from 0 to 1. */
export type SoundSettings = { isMuted: boolean; musicVolume: number; effectVolume: number }

export const DEFAULT_SOUND_SETTINGS: SoundSettings = { isMuted: false, musicVolume: 0.7, effectVolume: 1 }

const STORAGE_KEY = 'tilecraft.previewSound'

const volume = (value: unknown, fallback: number) => (typeof value === 'number' && value >= 0 && value <= 1 ? value : fallback)

/** Stored in the browser, because they belong to the listener and not to the project. */
export function readSoundSettings(): SoundSettings {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Record<keyof SoundSettings, unknown>> | null
    return {
      isMuted: stored?.isMuted === true,
      musicVolume: volume(stored?.musicVolume, DEFAULT_SOUND_SETTINGS.musicVolume),
      effectVolume: volume(stored?.effectVolume, DEFAULT_SOUND_SETTINGS.effectVolume),
    }
  } catch {
    return DEFAULT_SOUND_SETTINGS
  }
}

export function writeSoundSettings(settings: SoundSettings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // The settings then only last until the preview closes.
  }
}
