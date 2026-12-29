import { packReference, SOUND_PACK } from './soundPack'

/** Music loops and can be long, effects are short. */
export type AudioKind = 'music' | 'effect'

/** What settings store to use a clip: "custom:<id>" or "bundled:<id>". It stays the same when the clip is renamed. */
export type AudioReference = string

export type PlayableClip = {
  reference: AudioReference
  name: string
  kind: AudioKind
  audioUrl: string
}

/** A clip that was uploaded to the project. */
export type AudioClip = PlayableClip & {
  id: string
  format: 'mp3' | 'wav' | 'ogg'
  sizeBytes: number
}

/** Clips that every project can use without an upload. */
export const BUNDLED_CLIPS: PlayableClip[] = SOUND_PACK.map(({ id, name, kind }) => ({ reference: packReference(id), name, kind, audioUrl: `/sounds/${id}.flac` }))

/** The same limits as in the backend (`AudioKind`). */
export const MAX_MEGABYTES: Record<AudioKind, number> = { music: 10, effect: 2 }

const MEGABYTE = 1024 * 1024

export function formatSize(bytes: number) {
  return bytes < MEGABYTE ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / MEGABYTE).toFixed(1)} MB`
}
