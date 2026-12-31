import type { HudOptions } from '../../model/hudSettings'
import type { HudIconImages } from './hudIcons'
import type { GameEvent } from './observation'
import type { ActorImages } from '../../model/actionDrawing'
import type { Equipment } from '../../model/equipment'
import type { NpcSprites } from './NpcFigure'
import type { EnemyKind } from './EnemyEntity'
import type { EffectSprites } from './VisualEffects'
import type { Random } from './enemyMovement'
import type { MapPlace } from './mapOverview'
import type { ProjectSounds, SoundChoice, SoundCue } from '../../model/soundCues'
import type { SoundAction } from '../../model/soundEvent'
import type { GameMap, GroupNeighbors, MapEvent, MapGroup, MapObject, ObjectType, TileHitbox, Tileset } from '../../model/types'
import type { StoryPhase } from '../../model/story'

export type LoadedMap = GameMap

export type ScreenTransitionDirection = 'east' | 'west' | 'north' | 'south'

export interface ScreenTransition {
  direction: ScreenTransitionDirection
  fromMap: LoadedMap
  toMap: LoadedMap
  /** Upper left corner of the new map. This and the camera use the pixel coordinates of the old map. */
  origin: { x: number; y: number }
  cameraFrom: { x: number; y: number }
  cameraTo: { x: number; y: number }
  playerEntryX: number
  playerEntryY: number
  playerStartX: number
  playerStartY: number
  progress: number
  duration: number
  elapsed: number
}

export type TileImageKey = `${number}:${number}`
export type TileImageSource = HTMLImageElement | HTMLCanvasElement
export type TileImageMap = Map<TileImageKey, TileImageSource>
export type TileHitboxKey = `${number}:${number}`
export type TileHitboxMap = Map<TileHitboxKey, TileHitbox>

/** The tiles that the player can swim in, and drown. */
export type WaterTiles = ReadonlySet<TileHitboxKey>

/** What the engine needs to know about a tileset. Its images and hitboxes are prepared before. */
export type AnimatedTileset = Pick<Tileset, 'id' | 'columns' | 'tileMap'>

/** Images for the menu by item ID. */
export type ItemIcons = ReadonlyMap<string, HTMLCanvasElement>

export type GameEngineAssets = {
  tilesets: AnimatedTileset[]
  objectTypes: ObjectType[]
  tileImages: TileImageMap
  tileHitboxes: TileHitboxMap
  /** Default: no water. */
  waterTiles?: WaterTiles
  /** All groups of the project. They decide which maps belong to a dungeon. */
  mapGroups?: MapGroup[]
  /** The places of all maps of the project, for the page "Map" of the menu. */
  maps?: MapPlace[]
  /** The events of all maps of the project. Without them, only the start map has return routes of bidirectional warps. */
  projectEvents?: MapEvent[]
  /** The named phases of the story. Default: only the built-in one. */
  storyPhases?: readonly StoryPhase[]
  /** The items and action sets of the project. */
  equipment?: Pick<Equipment, 'items' | 'actionSets'>
  itemIcons?: ItemIcons
  /** The icons of the HUD that the project replaces. */
  hudIcons?: HudIconImages
  hudOptions?: HudOptions
  /** The enemy types of the project by ID. Placed enemies of another type are left out. */
  enemyKinds?: ReadonlyMap<string, EnemyKind>
  /** The sprites of NPCs by ID. An NPC whose sprite is missing is not drawn. */
  npcSprites?: NpcSprites
  /** The sprites of visual effects by ID. An effect whose sprite is missing is left out. */
  effectSprites?: EffectSprites
  /** Decides where enemies wander. Default: `Math.random`. */
  random?: Random
  /** Images of other sprites that held art is cut from, by sprite ID. */
  heldImages?: ActorImages['held']
}

export type RunOutcome = { kind: 'death' } | { kind: 'victory'; message: string }

/** An enemy that fights with the player, for its music. */
export type Fight = { isBoss: boolean; music: SoundChoice | null }

/** What the engine tells the sound of the game. It only reports what happens and does not know what plays. */
export interface GameSounds {
  /** All enemies that fight at the moment, from the first to the last one. */
  changeFights(fights: readonly Fight[]): void
  /** Something has happened that can have a sound. `own` replaces the ones of the project. */
  play(cue: SoundCue, own?: ProjectSounds | null): void
  /** For a sound event. */
  run(action: SoundAction): void
  /** The run has ended, so the music stops. The first one of the cues that has a sound is heard. */
  finish(...cues: SoundCue[]): void
  /** The run begins again. Nothing of its end may still be heard. */
  reset(): void
}

/** An item action has destroyed a placed object. */
export type Destruction = {
  mapId: number
  object: MapObject
  /** The upper left corner in pixels where the object was, also if it was pushed there. */
  position: { x: number; y: number }
}

export type GameEngineApi = {
  sounds?: GameSounds
  onOutcome?: (outcome: RunOutcome) => void
  authToken: string | null
  /** Called after the player has arrived on another map. */
  onMapChange?: (map: LoadedMap) => void
  /** Called once for each destroyed object until it is reset. Not when it is collected or only switches its state. */
  onObjectDestroyed?: (destruction: Destruction) => void
  /** What happens in the game, in its order. For tests and tools. The callback must not change the game. */
  onEvent?: (event: GameEvent) => void
}

export type NeighborCacheKey = `${number}:${number}:${number}`
export type NeighborData = GroupNeighbors

export function tileAssetKey(tilesetId: number | null, tileIndex: number): TileImageKey | null {
  return tilesetId === null ? null : `${tilesetId}:${tileIndex}`
}
