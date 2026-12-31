import type { AudioClip, AudioKind } from '../../model/audioClips'
import { NO_DROPS } from '../../model/drops'
import { emptyEquipment } from '../../model/equipment'
import { emptyStory } from '../../model/story'
import { slotOfTile } from '../../model/tileSlots'
import type { EnemyType, GameMap, LayerType, MapEvent, MapGroup, MapGroupType, MapObject, ObjectStateTransition, ObjectType, Project, SourceImage, TileCell, TileGroup, Tileset, TransitionRule } from '../../model/types'

export const PROJECT_ID = 1
export const VILLAGE_ID = 1
export const FOREST_ID = 2
export const OVERWORLD_ID = 5
export const TERRAIN_ID = 10
export const PROPS_ID = 20
export const HERO_ID = 30

const CREATED_AT = '2026-01-01T00:00:00.000Z'
const timestamps = { createdAt: CREATED_AT, updatedAt: CREATED_AT }

export type EditorData = {
  projects: Project[]
  maps: GameMap[]
  mapGroups: MapGroup[]
  tilesets: Tileset[]
  objectTypes: ObjectType[]
  enemyTypes: EnemyType[]
  events: MapEvent[]
  /** Stored source images. Without a size in `SOURCE_IMAGE_SIZES`, an uploaded image has 64x32 px. */
  sourceImages: SourceImage[]
  audioClips: AudioClip[]
}

export function makeMap(id: number, name: string, overrides: Partial<GameMap> = {}, tiles: Partial<Record<LayerType, TileCell[]>> = {}): GameMap {
  const layerTypes: LayerType[] = ['background', 'object', 'foreground', 'collision', 'event']
  return {
    id,
    projectId: PROJECT_ID,
    name,
    width: 5,
    height: 4,
    tileWidth: 16,
    tileHeight: 16,
    layers: layerTypes.map((type, order) => ({
      id: order + 1,
      name: type,
      type,
      visible: true,
      locked: false,
      order,
      tiles: tiles[type] ?? [],
    })),
    objects: [],
    enemies: [],
    npcs: [],
    phases: [],
    spawnPoint: null,
    mapGroupId: null,
    music: null,
    fightMusic: null,
    gridCol: null,
    gridRow: null,
    version: 0,
    ...timestamps,
    ...overrides,
  }
}

export function makeGroup(id: number, name: string, type: MapGroupType = 'world', overrides: Partial<MapGroup> = {}): MapGroup {
  return { id, projectId: PROJECT_ID, name, type, isOverworld: false, minCols: 2, minRows: 2, music: null, ...timestamps, ...overrides }
}

/** A tileset with tiles that are not solid, in one group. The slots fill the sheet row by row. Without `columns`, it has one row. */
export function makeTileset(id: number, name: string, tileCount: number, overrides: Partial<Tileset> = {}): Tileset {
  const columns = overrides.columns ?? tileCount
  const slots = Array.from({ length: tileCount }, (_, index) => slotOfTile(index, columns))
  return {
    id,
    projectId: PROJECT_ID,
    name,
    imageUrl: `/assets/${id}.png`,
    assetType: 'environment',
    type: 'background',
    tileWidth: 16,
    tileHeight: 16,
    columns,
    rows: 1,
    margin: 0,
    spacing: 0,
    tileMap: Object.fromEntries(slots.map((slot) => [slot, {}])),
    groups: tileCount === 0 ? [] : [makeTileGroup(`tiles-${id}`, `${name} tiles`, 'floor', tileCount, 1, slots)],
    ...timestamps,
    ...overrides,
  }
}

/** A tileset made of single tiles, like the backend creates it. Its slots ("column,row") are 16 columns wide. */
export function makeComposedTileset(id: number, name: string, slots: string[], groups: TileGroup[], overrides: Partial<Tileset> = {}): Tileset {
  return makeTileset(id, name, 0, {
    columns: 16,
    rows: 1,
    composedWidth: 256,
    composedHeight: 16,
    tileMap: Object.fromEntries(slots.map((slot) => [slot, { animated: false }])),
    groups,
    ...overrides,
  })
}

/** A tile group. The tiles are slots of the sheet and fill the group row by row. */
export function makeTileGroup(id: string, name: string, tileType: string, width: number, height: number, tiles: string[], metadata: Record<string, unknown> = {}): TileGroup {
  const solid = tileType === 'wall' || tileType === 'object'
  return {
    id,
    name,
    type: tileType,
    tiles,
    metadata: { width, height, tileType, solid, defaultCollision: solid ? 'solid' : 'none', collisionBehavior: 'group', ...metadata },
  }
}

/** How `shownTile` of the editor harness names a tile. */
export function tileKey(tilesetId: number, tileIndex: number) {
  return `${tilesetId}/${tileIndex}`
}

/** An object type with the states "closed" and "open", like the ones that migration V24 creates from old key doors. */
/** Transitions of a tile together with their rules. `createEngine` gives the rules to all objects of the type. */
export function withRules(transitions: Array<ObjectStateTransition & TransitionRule>): ObjectStateTransition[] {
  return transitions
}

export function makeKeyDoorType(id: string, item = 'small_key', consume = true): ObjectType {
  const type = makeObjectType(id, id, 0)
  return {
    ...type,
    config: {
      ...type.config,
      isStateful: true,
      stateDefs: [
        { id: 'closed', name: 'Closed', collision: 'solid', sprite: { tileIndex: 0, x: 0, y: 0 } },
        { id: 'open', name: 'Open', collision: 'passable', sprite: { tileIndex: 0, x: 0, y: 0 }, absent: true },
      ],
      stateTransitions: withRules([
        { id: 'use-item', fromStateId: 'closed', toStateId: 'open', condition: 'on_interact', requirement: { item, consume } },
      ]),
    },
  }
}

export function makeObjectType(id: string, name: string, tileIndex: number, spanX = 1): ObjectType {
  return {
    id,
    projectId: PROJECT_ID,
    tilesetId: PROPS_ID,
    name,
    category: 'decoration',
    spanX,
    spanY: 1,
    config: { visual: { tileIndex, spanX, spanY: 1 }, defaultSolid: false },
    ...timestamps,
  }
}

export function makeEnemyType(id: string, name: string, overrides: Partial<EnemyType> = {}): EnemyType {
  return {
    id, projectId: PROJECT_ID, spriteId: HERO_ID, name,
    config: { moveSpeed: 2, collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 }, movement: { type: 'wander', radius: 3 }, touchDamage: 1, hitPoints: 1, immuneTags: [], senses: null, attacks: [], sounds: {}, drops: NO_DROPS },
    ...timestamps, ...overrides,
  }
}

export function makeObject(id: string, objectTypeId: string, x: number, y: number): MapObject {
  return {
    id,
    objectTypeId,
    x,
    y,
    properties: { objectTypeId, movement: null, interaction: null, solidOverride: null },
  }
}

export function makeEvent(id: number, x: number, y: number, overrides: Partial<MapEvent> = {}): MapEvent {
  return {
    id,
    mapId: VILLAGE_ID,
    name: 'warp',
    x,
    y,
    type: 'warp',
    iconTile: null,
    properties: {},
    objectTypeId: null,
    ...timestamps,
    ...overrides,
  }
}

/**
 * Village (5x4), opened first:
 * - background: tile 0 at (0,0) and (1,0)
 * - collision: (4,3)
 * - objects: "crate-1" at (3,1), "table-1" at (0,3) covering (0,3) and (1,3)
 * - event 500 at (2,2)
 *
 * Forest (5x4) is empty apart from tile 1 at (0,0).
 * The third tile of "Props" has no object type yet.
 */
export function makeEditorData(): EditorData {
  return {
    projects: [{
      id: PROJECT_ID,
      ownerId: 1,
      name: 'Adventure',
      description: null,
      entryPoint: { mapId: VILLAGE_ID, x: 1, y: 1 },
      playerConfig: { spriteId: HERO_ID, moveSpeed: 3, pushDuration: 0.15, collisionBox: { offsetX: 2, offsetY: 6, width: 12, height: 10 } },
      equipment: emptyEquipment,
      hudSettings: null,
      sounds: {},
      story: emptyStory,
      overworldGroupId: null,
      ...timestamps,
    }],
    maps: [
      makeMap(VILLAGE_ID, 'Village', {
        objects: [makeObject('crate-1', '100', 3, 1), makeObject('table-1', '101', 0, 3)],
      }, {
        background: [
          { x: 0, y: 0, tilesetId: TERRAIN_ID, tileIndex: 0 },
          { x: 1, y: 0, tilesetId: TERRAIN_ID, tileIndex: 0 },
        ],
        collision: [{ x: 4, y: 3, tilesetId: null, tileIndex: 0 }],
      }),
      makeMap(FOREST_ID, 'Forest', {}, { background: [{ x: 0, y: 0, tilesetId: TERRAIN_ID, tileIndex: 1 }] }),
    ],
    mapGroups: [makeGroup(OVERWORLD_ID, 'Overworld', 'world', { isOverworld: true })],
    tilesets: [
      makeTileset(TERRAIN_ID, 'Terrain', 3),
      makeTileset(PROPS_ID, 'Props', 3, { type: 'object' }),
      makeTileset(HERO_ID, 'Hero', 1, { assetType: 'character', type: undefined, metadata: { states: [] } }),
    ],
    objectTypes: [makeObjectType('100', 'Crate', 0), makeObjectType('101', 'Table', 1, 2)],
    enemyTypes: [],
    sourceImages: [],
    audioClips: [],
    events: [makeEvent(500, 2, 2)],
  }
}

export const SOURCE_IMAGE_SIZES: Record<string, { width: number; height: number }> = { 'larger.png': { width: 64, height: 64 } }

/** A stored image with the URL `/assets/sources/<name>`. */
export function makeSourceImage(id: number, fileName: string): SourceImage {
  return { id, fileName, imageUrl: `/assets/sources/${fileName}`, ...(SOURCE_IMAGE_SIZES[fileName] ?? { width: 64, height: 32 }) }
}

export function makeAudioClip(id: string, name: string, kind: AudioKind): AudioClip {
  return { id, reference: `custom:${id}`, name, kind, format: 'mp3', sizeBytes: 2048, audioUrl: `/assets/projects/${PROJECT_ID}/audio/${id}.mp3` }
}

/** The tile of "Props" with the object type of the crate. */
export const CRATE_TILE = 0

/** Makes a tile of "Props" an object with states, like the tab "States" of the tileset. */
export function defineStates(data: EditorData, tileIndex: number, states: Record<string, unknown>) {
  const slots = ['0,0', '1,0', '2,0']
  data.tilesets = data.tilesets.map((tileset) => (tileset.id !== PROPS_ID ? tileset : makeComposedTileset(PROPS_ID, 'Props', slots, [
    makeTileGroup('props', 'Props', 'object', 3, 1, slots, { tileOverrides: { [tileIndex + 1]: { isStateful: true, ...states } } }),
  ], { type: 'object' })))
}
