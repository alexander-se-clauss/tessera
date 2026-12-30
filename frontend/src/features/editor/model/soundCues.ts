import type { AudioKind, AudioReference } from './audioClips'
import { packReference, SOUND_PACK } from './soundPack'
import type { ObjectType } from './types'

/** A clip, or explicitly no sound. */
export type SoundChoice = AudioReference | typeof SOUND_OFF
export const SOUND_OFF = 'off'

export type SoundSection = 'music' | 'combat' | 'items' | 'world' | 'menus' | 'outcomes'

type Cue = { id: string; section: SoundSection; kind: AudioKind; label: string }

/** Everything in the game that can have a sound. The IDs are stored in the project, so they must not change. */
export const SOUND_CUES = [
  { id: 'areaMusic', section: 'music', kind: 'music', label: 'Exploration' },
  { id: 'battleMusic', section: 'music', kind: 'music', label: 'Battle' },
  { id: 'bossMusic', section: 'music', kind: 'music', label: 'Boss battle' },

  { id: 'swing', section: 'combat', kind: 'effect', label: 'Player attacks' },
  { id: 'enemyAttack', section: 'combat', kind: 'effect', label: 'Enemy attacks' },
  { id: 'wallStrike', section: 'combat', kind: 'effect', label: 'Attack hits a wall' },
  { id: 'block', section: 'combat', kind: 'effect', label: 'Attack is blocked' },
  { id: 'enemyHurt', section: 'combat', kind: 'effect', label: 'Enemy is hurt' },
  { id: 'enemyDefeat', section: 'combat', kind: 'effect', label: 'Enemy is defeated' },
  { id: 'playerHurt', section: 'combat', kind: 'effect', label: 'Player is hurt' },

  { id: 'rupee', section: 'items', kind: 'effect', label: 'Rupees' },
  { id: 'key', section: 'items', kind: 'effect', label: 'Key' },
  { id: 'heart', section: 'items', kind: 'effect', label: 'Heart' },
  { id: 'item', section: 'items', kind: 'effect', label: 'Other item' },
  { id: 'treasure', section: 'items', kind: 'effect', label: 'Important reward' },
  { id: 'itemUse', section: 'items', kind: 'effect', label: 'Item is used' },

  { id: 'footstep', section: 'world', kind: 'effect', label: 'Footstep' },
  { id: 'bump', section: 'world', kind: 'effect', label: 'Player bumps into a wall' },
  { id: 'chest', section: 'world', kind: 'effect', label: 'Chest opens' },
  { id: 'locked', section: 'world', kind: 'effect', label: 'Locked' },
  { id: 'unlock', section: 'world', kind: 'effect', label: 'Lock opens' },
  { id: 'door', section: 'world', kind: 'effect', label: 'Door' },
  { id: 'switch', section: 'world', kind: 'effect', label: 'Switch' },
  { id: 'push', section: 'world', kind: 'effect', label: 'Block is pushed' },
  { id: 'break', section: 'world', kind: 'effect', label: 'Object breaks' },
  { id: 'warp', section: 'world', kind: 'effect', label: 'Warp' },
  { id: 'checkpoint', section: 'world', kind: 'effect', label: 'Checkpoint' },

  { id: 'menuOpen', section: 'menus', kind: 'effect', label: 'Menu opens' },
  { id: 'menuClose', section: 'menus', kind: 'effect', label: 'Menu closes' },
  { id: 'menuMove', section: 'menus', kind: 'effect', label: 'Selection moves' },
  { id: 'equip', section: 'menus', kind: 'effect', label: 'Item is equipped' },
  { id: 'confirm', section: 'menus', kind: 'effect', label: 'Confirm' },
  { id: 'cancel', section: 'menus', kind: 'effect', label: 'Cancel' },
  { id: 'unavailable', section: 'menus', kind: 'effect', label: 'Not possible' },
  { id: 'dialogAdvance', section: 'menus', kind: 'effect', label: 'Dialog goes on' },

  { id: 'playerDeath', section: 'outcomes', kind: 'effect', label: 'Player dies' },
  { id: 'gameOver', section: 'outcomes', kind: 'effect', label: 'Game over' },
  { id: 'respawn', section: 'outcomes', kind: 'effect', label: 'Respawn' },
  { id: 'victory', section: 'outcomes', kind: 'effect', label: 'Victory' },
] as const satisfies readonly Cue[]

export type SoundCue = (typeof SOUND_CUES)[number]['id']

/** The sounds of a project. A cue that is missing is not set and stays silent. */
export type ProjectSounds = Partial<Record<SoundCue, SoundChoice>>

/** A ready set of sounds. */
export type SoundPreset = { id: string; name: string; sounds: ProjectSounds }

export const SOUND_PRESETS: SoundPreset[] = [
  { id: 'adventure', name: 'Adventure', sounds: Object.fromEntries(SOUND_PACK.flatMap(({ id, cue }) => (cue ? [[cue, packReference(id)]] : []))) },
]

/** The name of "off" where it does not silence anything: what plays in the room goes on during a fight. */
export const KEEP_ROOM_MUSIC = 'Keep room music'

/**
 * The clip to play, or null for silence. The first local choice that is set wins, then the project. "Off" is a choice, too.
 * A clip that no longer exists is still returned: it is silent, and no other sound takes its place.
 */
export function resolveSound(sounds: ProjectSounds, cue: SoundCue, ...local: Array<SoundChoice | null | undefined>): AudioReference | null {
  const choice = local.find((candidate) => candidate != null) ?? sounds[cue] ?? null
  return choice === SOUND_OFF ? null : choice
}

/** The clips of all effects, for example to load them before they are needed. */
export function effectClips(places: Array<ProjectSounds | null | undefined>): AudioReference[] {
  const effects = SOUND_CUES.filter(({ kind }) => kind === 'effect')
  const clips = places.flatMap((sounds) => effects.flatMap(({ id }) => sounds?.[id] ?? []))
  return [...new Set(clips)].filter((clip) => clip !== SOUND_OFF)
}

/** The clips that transitions of objects have instead of the ones of the project. */
export function transitionClips(objectTypes: ObjectType[]): AudioReference[] {
  const sounds = objectTypes.flatMap(({ config }) => (config.isStateful ? config.stateTransitions ?? [] : []).flatMap(({ sound }) => sound ?? []))
  return [...new Set(sounds)].filter((sound) => sound !== SOUND_OFF)
}

/** Null removes the choice. */
export function withSound(sounds: ProjectSounds, cue: SoundCue, choice: SoundChoice | null): ProjectSounds {
  const next = { ...sounds }
  if (choice === null) delete next[cue]
  else next[cue] = choice
  return next
}

/**
 * The cues that the creator has chosen and the preset would change. What comes from any preset is not a choice of the
 * creator, so that another preset can replace it.
 */
export function customCues(sounds: ProjectSounds, preset: SoundPreset, presets: SoundPreset[]): SoundCue[] {
  return SOUND_CUES.map(({ id }) => id).filter((id) => {
    const choice = sounds[id]
    return choice !== undefined && preset.sounds[id] !== undefined && preset.sounds[id] !== choice
      && !presets.some((candidate) => candidate.sounds[id] === choice)
  })
}

/** Cues without a sound in the preset stay as they are. */
export function applyPreset(sounds: ProjectSounds, preset: SoundPreset, kept: SoundCue[]): ProjectSounds {
  const next = { ...sounds, ...preset.sounds }
  for (const cue of kept) next[cue] = sounds[cue]
  return next
}

export function hasSameSounds(first: ProjectSounds, second: ProjectSounds): boolean {
  return SOUND_CUES.every(({ id }) => first[id] === second[id])
}
