export type LayerType = 'background' | 'foreground' | 'object' | 'collision' | 'event'
export type EditorTab = 'background' | 'objects' | 'events' | 'collision'
export type TileType = 'floor' | 'wall' | 'water' | 'object'
export type EventType = 'npc' | 'door' | 'teleport' | 'trigger' | 'item' | 'script' | 'warp' | 'checkpoint' | 'custom'
export type AssetType = 'environment' | 'character'
export type MapGroupType = 'world' | 'dungeon' | 'area'
export type TileGroupCategory = 'GROUP' | 'CHARACTER_STATE'
export type DrawMode = 'select' | 'single' | 'area' | 'erase'

export type TileCell = {
  x: number
  y: number
  tilesetId: number | null
  tileIndex: number
}

export type MapLayer = {
  id: number
  name: string
  type: LayerType
  visible: boolean
  locked: boolean
  order: number
  tiles: TileCell[]
}

export type SpawnPoint = {
  x: number
  y: number
}

export type EntryPoint = {
  mapId: number
  x: number
  y: number
}

export type CollisionBox = {
  offsetX: number
  offsetY: number
  width: number
  height: number
}

export type PlayerConfig = {
  spriteId: number
  moveSpeed: number
  collisionBox: CollisionBox
  mirrorMovements?: MirrorMovements
}

export type MirrorMovements = {
  leftToRight: boolean
  rightToLeft: boolean
}

export type MapGroup = {
  id: number
  projectId: number
  name: string
  type: MapGroupType
  isOverworld: boolean
  minCols: number
  minRows: number
  createdAt: string
  updatedAt: string
}

export type GroupNeighborCell = {
  mapId: number
  mapName: string
  col: number
  row: number
}

export type GroupNeighbors = {
  north: GroupNeighborCell | null
  south: GroupNeighborCell | null
  east: GroupNeighborCell | null
  west: GroupNeighborCell | null
}

export type Project = {
  id: number
  ownerId: number
  name: string
  description: string | null
  entryPoint: EntryPoint | null
  playerConfig: PlayerConfig | null
  overworldGroupId: number | null
  createdAt: string
  updatedAt: string
}

export type GameMap = {
  id: number
  projectId: number
  name: string
  width: number
  height: number
  tileWidth: number
  tileHeight: number
  layers: MapLayer[]
  objects: MapObject[]
  spawnPoint: SpawnPoint | null
  mapGroupId: number | null
  gridCol: number | null
  gridRow: number | null
  /** Raised by the server with every change of the content. */
  version: number
  createdAt: string
  updatedAt: string
}

export type MapObject = {
  id: string
  objectTypeId: string
  x: number
  y: number
  properties: ObjectInstanceProperties
}

export type Tileset = {
  id: number
  projectId: number
  name: string
  imageUrl: string
  assetType: AssetType
  type?: 'background' | 'object'
  tileWidth: number
  tileHeight: number
  columns: number
  rows: number
  composedWidth?: number
  composedHeight?: number
  margin: number
  spacing: number
  sourceImportId: number | null
  metadata?: Record<string, unknown>
  tileMap?: Record<string, ComposedTileMetadata>
  tiles: TilesetTile[]
  groups: TileGroup[]
  createdAt: string
  updatedAt: string
}

export type ComposedTileMetadata = {
  sourceRef?: string
  animated?: boolean
  frameCount?: number
  frameDuration?: number
  frameSlots?: Array<{ col: number; row: number }>
  /** Applied when the tile is drawn. The image keeps the original pixels. */
  blockedColors?: string[]
  deletedPixels?: string[]
  /** Unknown for tiles that were imported before source images were stored. */
  source?: SourceImageRegion
}

export type TileHitbox = {
  offsetX: number
  offsetY: number
  width: number
  height: number
}

export type TileMetadata = {
  tileType: TileType
  solid: boolean
  hitbox?: TileHitbox
  groupId?: number
  groupName?: string
  groupCategory?: string
  groupX?: number
  groupY?: number
  defaultSolid?: boolean
  defaultCollision?: string
}

export type TilesetTile = {
  id: number
  extractedTileId: number
  index: number
  imageUrl: string
  metadata: TileMetadata
}

export type TileRef = {
  tileId: number
  x: number
  y: number
  /** The tile was outside when its group got smaller. It remembers its cell, but is not in the grid and not in the palettes. */
  unplaced?: boolean
}

export type TileGroup = {
  id: number | string
  name: string
  type: AssetType | TileType | 'object' | string
  category?: TileGroupCategory
  tileRefs?: TileRef[]
  tileRefSlots?: string[]
  tiles?: string[]
  solid?: boolean
  metadata?: Record<string, unknown>
  orderIndex?: number
}

export type SourceOccurrence = {
  x: number
  y: number
}

/** An original image of the project that tiles are cut from. */
export type SourceImage = {
  id: number
  fileName: string
  imageUrl: string
  width: number
  height: number
}

export type SourceImageRegion = { imageId: number; x: number; y: number; width: number; height: number }

/** With an URL, the tile is drawn from the source image, because the tileset can still have other pixels. */
export type TileSource = SourceImageRegion & { url?: string }

export type ExtractedTile = {
  id: number
  index: number
  hash: string
  imageUrl: string
  sourceOccurrences: SourceOccurrence[]
  /** The region of a source image that the tile was cut from, if it is known. */
  source?: TileSource
}

export type IconTile = {
  tilesetId: number | null
  tileIndex: number
}

export type MapEvent = {
  id: number
  mapId: number
  name: string
  x: number
  y: number
  type: EventType
  iconTile: IconTile | null
  properties: Record<string, unknown>
  objectTypeId: string | null
  createdAt: string
  updatedAt: string
}

export type ObjectTypeCategory = 'item' | 'decoration' | 'hazard' | 'interactive'
export type MovementPattern = 'push_once' | 'push_infinite' | 'patrol' | 'bounce'
export type MovementDirection = 'horizontal' | 'vertical' | 'any'
export type InteractionType = 'toggle_state' | 'collect' | 'talk' | 'trigger'
export type ObjectInteraction =
  | {
      type: 'collect'
      lootType?: string
      lootAmount?: number
      triggerId?: string
      itemId?: string
    }
  | {
      type: 'toggle_state'
      targetState?: string
      triggerId?: string
    }
  | {
      type: 'talk'
      triggerId?: string
    }
  | {
      type: 'trigger'
      triggerId?: string
    }

export type AnimFrame = { tileIndex: number; duration: number }
export type ObjectStateConfig = {
  name: string
  tileIndex: number
  animation?: { frames: AnimFrame[]; loop: boolean }
}
export type ObjectTypeConfig = {
  visual: { tileIndex: number; spanX: number; spanY: number }
  animation?: { frames: AnimFrame[]; loop: boolean }
  states?: ObjectStateConfig[]
  defaultState?: string
  defaultSolid: boolean
  isStateful?: boolean
  stateDefs?: ObjectStateDef[]
  stateTransitions?: ObjectStateTransition[]
}
export type PushDirections = {
  up: boolean
  down: boolean
  left: boolean
  right: boolean
}

// Condition under which an object broadcasts its trigger ID.
export type TriggerCondition = 'on_pushed' | 'on_touched' | 'on_interact' | 'on_state_change'

export type TriggerEmitter = {
  triggerId: string       // unique per map
  condition: TriggerCondition
}

export type TriggerListener = {
  triggerId: string       // references an emitter on the same map
  targetStateId?: string  // stateful objects: transition to this state on trigger
}

// Stateful object model (type-level, defined at import).
// v1: one static sprite per state; future: extend sprite to frames without migration.
export type ObjectStateDef = {
  id: string
  name: string
  sprite: { tileIndex: number; x?: number; y?: number }
  collision: 'solid' | 'passable'
  /** The object is not there in this state: it is not drawn, never solid and cannot be used, but it receives triggers. */
  absent?: boolean
}

export type ObjectStateTransitionCondition = 'on_interact' | 'on_touched' | 'on_pushed' | 'on_trigger'

/** An item that the player must have in the map group. */
export type ItemRequirement = {
  item: string
  /** Only for items with an ID, such as equipment. */
  itemId?: string
  /** Whether the item is used up. */
  consume: boolean
}

/** Defined for the tile. What starts it is set for each placed object (`TransitionRule`). */
export type ObjectStateTransition = {
  id: string
  fromStateId: string
  toStateId: string
}

/** What starts a transition of a placed object. */
export type TransitionRule = {
  condition: ObjectStateTransitionCondition
  requirement?: ItemRequirement
}

export type ObjectInstanceProperties = {
  objectTypeId: string
  currentState?: string | null
  visible?: boolean | null
  movement?: {
    pattern: MovementPattern
    direction?: MovementDirection
    speed?: number
    patrolDistance?: number
  } | null
  interaction?: ObjectInteraction | null
  solidOverride?: boolean | null
  // Push direction restriction: only meaningful when movement.pattern is a pushable type.
  // Absent means all directions are allowed.
  pushDirections?: PushDirections
  // Emitter: broadcasts triggerId when condition fires.
  emitter?: TriggerEmitter
  // Listener: reacts to a trigger broadcast with an action.
  listener?: TriggerListener
  // Stateful instance config (only meaningful when objectType.config.isStateful).
  initialStateId?: string
  /** By transition ID. A transition without a rule never starts. */
  transitionRules?: Record<string, TransitionRule>
  resetBehavior?: 'never' | 'on_room_exit' | 'on_respawn'
}
export type ObjectType = {
  id: string
  projectId: number
  tilesetId: number
  name: string
  category: ObjectTypeCategory
  spanX: number
  spanY: number
  config: ObjectTypeConfig
  createdAt: string
  updatedAt: string
}
export type ObjectTypeRequest = {
  name: string
  category: ObjectTypeCategory
  tilesetId: number
  spanX?: number
  spanY?: number
  config: ObjectTypeConfig
}
export type SelectedCell = {
  x: number
  y: number
}

export type SelectedArea = {
  start: SelectedCell
  end: SelectedCell
}

export type ProjectRequest = {
  name: string
  description?: string
}

export type MapGroupRequest = {
  name: string
  type: MapGroupType
  isOverworld: boolean
  minCols?: number
  minRows?: number
}

export type AssignMapToGroupRequest = {
  mapGroupId: number | null
  gridCol: number | null
  gridRow: number | null
}

export type MapCreateRequest = {
  name: string
  width?: number
  height?: number
  tileWidth?: number
  tileHeight?: number
  layers?: MapLayer[]
  objects?: MapObject[]
  mapGroupId?: number | null
}

export type MapUpdateRequest = {
  name: string
  width: number
  height: number
  tileWidth: number
  tileHeight: number
  layers: MapLayer[]
  objects: MapObject[]
  spawnPoint: SpawnPoint | null
  /** The version that the changes are based on. */
  version: number
}

export type TilesetRequest = {
  name: string
  type?: 'background' | 'object'
  imageUrl?: string
  assetType?: AssetType
  tileWidth: number
  tileHeight: number
  columns?: number
  rows?: number
  margin?: number
  spacing?: number
  metadata?: Record<string, unknown>
}

export type TilesetGroupRequest = {
  name?: string
  width?: number
  height?: number
  type?: TileType | 'object' | string
  orderIndex?: number
  metadata?: Record<string, unknown>
}

export type AssignTileToGroupRequest = {
  tilesetId: number
  groupId: string
  projectId: number
  sourceImage?: Blob
  tile: TileInstruction
}

export type RestitchTilesetTileRequest = {
  tilesetId: number
  projectId: number
  col: number
  row: number
  sourceImage?: Blob
  tile: TileInstruction
}

export type MoveTileToTilesetGroupRequest = {
  sourceTilesetId: number
  sourceGroupId: string
  projectId: number
  col: number
  row: number
  targetTilesetId: number
  targetGroupId: string
  duplicate?: boolean
}

/** Position on a stored source image. Without it, the pixels come from the uploaded image. */
type InstructionSource = { imageId: number; x: number; y: number }

/** Where the pixels of a tile come from, and how they are changed. */
export type TileInstruction = {
  clientId: string
  sourceX: number
  sourceY: number
  width: number
  height: number
  blockedColors?: string[]
  deletedPixels?: string[]
  animated?: boolean
  source?: InstructionSource
  frameDuration?: number
  frames?: Array<{ sourceX: number; sourceY: number; width: number; height: number; blockedColors?: string[]; deletedPixels?: string[]; source?: InstructionSource }> | null
}

export type EventRequest = {
  name: string
  x: number
  y: number
  type: EventType
  iconTile: IconTile | null
  properties: Record<string, unknown>
}
