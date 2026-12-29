import type { AudioKind } from './audioClips'
import type { SoundCue } from './soundCues'

type PackSound = { id: string; name: string; kind: AudioKind; cue?: SoundCue }

/**
 * The sounds that come with the editor, each with the cue that it has in the preset. Projects store the IDs, so an ID must
 * not change or disappear. `scripts/sound-pack` renders the files.
 */
export const SOUND_PACK: PackSound[] = [
  { id: 'village', name: 'Village', kind: 'music' },
  { id: 'overworld', name: 'Overworld', kind: 'music', cue: 'areaMusic' },
  { id: 'dungeon', name: 'Dungeon', kind: 'music' },
  { id: 'battle', name: 'Battle', kind: 'music', cue: 'battleMusic' },
  { id: 'boss-battle', name: 'Boss battle', kind: 'music', cue: 'bossMusic' },

  { id: 'sword-swing', name: 'Sword swing', kind: 'effect', cue: 'swing' },
  { id: 'enemy-attack', name: 'Enemy attack', kind: 'effect', cue: 'enemyAttack' },
  { id: 'wall-strike', name: 'Strike on a wall', kind: 'effect', cue: 'wallStrike' },
  { id: 'shield-block', name: 'Blocked strike', kind: 'effect', cue: 'block' },
  { id: 'enemy-hit', name: 'Enemy hit', kind: 'effect', cue: 'enemyHurt' },
  { id: 'enemy-defeat', name: 'Enemy defeat', kind: 'effect', cue: 'enemyDefeat' },
  { id: 'player-hurt', name: 'Player hurt', kind: 'effect', cue: 'playerHurt' },

  { id: 'rupee', name: 'Rupee', kind: 'effect', cue: 'rupee' },
  { id: 'key', name: 'Key', kind: 'effect', cue: 'key' },
  { id: 'heart', name: 'Heart', kind: 'effect', cue: 'heart' },
  { id: 'item-pickup', name: 'Item pickup', kind: 'effect', cue: 'item' },
  { id: 'treasure', name: 'Treasure', kind: 'effect', cue: 'treasure' },
  { id: 'item-use', name: 'Item use', kind: 'effect', cue: 'itemUse' },

  { id: 'footstep', name: 'Footstep', kind: 'effect', cue: 'footstep' },
  { id: 'bump', name: 'Bump', kind: 'effect', cue: 'bump' },
  { id: 'chest', name: 'Chest', kind: 'effect', cue: 'chest' },
  { id: 'locked', name: 'Locked', kind: 'effect', cue: 'locked' },
  { id: 'unlock', name: 'Unlock', kind: 'effect', cue: 'unlock' },
  { id: 'door', name: 'Door', kind: 'effect', cue: 'door' },
  { id: 'switch', name: 'Switch', kind: 'effect', cue: 'switch' },
  { id: 'block-push', name: 'Block push', kind: 'effect', cue: 'push' },
  { id: 'break', name: 'Break', kind: 'effect', cue: 'break' },
  { id: 'warp', name: 'Warp', kind: 'effect', cue: 'warp' },
  { id: 'checkpoint', name: 'Checkpoint', kind: 'effect', cue: 'checkpoint' },

  { id: 'menu-open', name: 'Menu open', kind: 'effect', cue: 'menuOpen' },
  { id: 'menu-close', name: 'Menu close', kind: 'effect', cue: 'menuClose' },
  { id: 'menu-move', name: 'Menu move', kind: 'effect', cue: 'menuMove' },
  { id: 'equip', name: 'Equip', kind: 'effect', cue: 'equip' },
  { id: 'confirm', name: 'Confirm', kind: 'effect', cue: 'confirm' },
  { id: 'cancel', name: 'Cancel', kind: 'effect', cue: 'cancel' },
  { id: 'unavailable', name: 'Not possible', kind: 'effect', cue: 'unavailable' },
  { id: 'dialog-next', name: 'Dialog next', kind: 'effect', cue: 'dialogAdvance' },

  { id: 'player-death', name: 'Player death', kind: 'effect', cue: 'playerDeath' },
  { id: 'game-over', name: 'Game over', kind: 'effect', cue: 'gameOver' },
  { id: 'respawn', name: 'Respawn', kind: 'effect', cue: 'respawn' },
  { id: 'victory', name: 'Victory fanfare', kind: 'effect', cue: 'victory' },
]

export const packReference = (id: string) => `bundled:${id}`
