import type { AudioReference } from './audioClips'
import { SOUND_OFF, type SoundChoice } from './soundCues'

/** What a sound event does. "off" is music that is silent, and "restore" goes back to the usual music. */
export type SoundAction =
  | { action: 'effect'; clip: AudioReference }
  | { action: 'music'; clip: SoundChoice }
  | { action: 'restore' }

export type SoundActionKind = SoundAction['action']

/** The stored setting, also while no clip is chosen. */
export function soundSetting({ sound }: Record<string, unknown>): { action: SoundActionKind; clip: SoundChoice | null } {
  const { action, clip } = (sound ?? {}) as Record<string, unknown>
  return {
    action: action === 'music' || action === 'restore' ? action : 'effect',
    clip: typeof clip === 'string' && clip !== '' ? clip as SoundChoice : null,
  }
}

/** Null if the clip is not chosen yet. */
export function soundAction(properties: Record<string, unknown>): SoundAction | null {
  const { action, clip } = soundSetting(properties)
  if (action === 'restore') return { action }
  if (clip === null) return null
  if (action === 'music') return { action, clip }
  return clip === SOUND_OFF ? null : { action, clip }
}
