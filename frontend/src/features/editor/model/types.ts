import type { ContactReactions } from './contactReactions'
import type { DropChances } from './drops'
import type { Equipment, Loadout } from './equipment'
import type { HudSettings } from './hudSettings'
import type { Rect } from './itemActions'
import type { PhaseEdits } from './phases'
import type { ProjectSounds, SoundChoice } from './soundCues'
import type { Story } from './story'
import type { Facing } from './spriteActions'

export * from './tileset'

export type LayerType = 'background' | 'foreground' | 'object' | 'collision' | 'event'
export type EditorTab = 'background' | 'objects' | 'enemies' | 'npcs' | 'events' | 'collision'
export type EventType = 'game_end' | 'advance_story' | 'npc' | 'door' | 'teleport' | 'trigger' | 'item' | 'script' | 'warp' | 'checkpoint' | 'message' | 'sound' | 'custom'
/** What the brush of the Events tab places. Game Start is the entry point of the project and no event of a map. */
export type EventTool = EventType | 'game_start'
export type MapGroupType = 'world' | 'dungeon' | 'area'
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

/** Where the player starts: the Game Start of the project, or temporarily the "Test from here" cell of a map. */
export type EntryPoint = {
  mapId: number
  x: number
  y: number
  /** Older projects and test positions have none. The player then looks down. */
  facing?: Facing | null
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
  /** Seconds per tile for all pushed blocks. Projects from before this setting have none. */
  pushDuration?: number | null
  /** Seconds after every damage. Projects from before this setting have none. */
  invincibleDuration?: number | null
  collisionBox: CollisionBox
  /** Around the feet, for walls and solid objects. Projects from before this setting have none, see `walkingAreaOf`. */
  walkingArea?: CollisionBox | null
  /** Off if it is missing. An item can also give the skill, see `Item.grantsSwimming`. */
  canSwim?: boolean | null
  /** The server keeps the stored one if it is not sent. */
  loadout?: Loadout | null
}

export type MapGroup = {
  id: number
  projectId: number
  name: string
  type: MapGroupType
  isOverworld: boolean
  minCols: number
  minRows: number
  /** Null for the music of the project. */
  music: SoundChoice | null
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
  equipment: Equipment
  /** Null for the built-in HUD. */
  hudSettings: HudSettings | null
  sounds: ProjectSounds
  story: Story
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
  enemies: PlacedEnemy[]
  npcs: PlacedNpc[]
  /** What the named story phases change. The lists above are the built-in phase. Use `resolveMap`. */
  phases: PhaseEdits[]
  spawnPoint: SpawnPoint | null
  mapGroupId: number | null
  gridCol: number | null
  gridRow: number | null
  /** Null for the music of the group or the project. */
  music: SoundChoice | null
  /** Of enemies that are no boss and have none of their own. Null for the one of the project, "off" keeps the music of the map. */
  fightMusic: SoundChoice | null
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

/** An enemy at the start of the game. The upper left corner of its collision box is in the corner of the cell. */
export type PlacedEnemy = {
  id: string
  enemyTypeId: string
  returns: EnemyReturn
  x: number
  y: number
  facing: Facing
  /** Sent when all enemies of the map with this ID are defeated. Nothing is sent without it. */
  triggerId?: string | null
  /** Replaces the fight music of the map, or the boss music of the project. */
  music?: SoundChoice | null
  /** The music of a boss goes before the one of other enemies. */
  isBoss?: boolean
  /** Replaces the chances of its type. Without them, it follows the type. */
  drops?: DropChances | null
}

/** A character that stands on a map. Its ID stays the same when it is moved or changed. */
export type PlacedNpc = {
  id: string
  /** A character sprite of the project. */
  spriteId: number
  x: number
  y: number
  facing: Facing
  /** The Message event of the map that the NPC says. It can be deleted in the meantime. */
  messageId?: number | null
}

/** What an enemy does on its own. Lengths are in tiles, from its start. */
export type EnemyMovement =
  | { type: 'stand' }
  | { type: 'wander'; radius: number }
  | { type: 'patrol'; axis: 'horizontal' | 'vertical'; distance: number }

/** How an enemy notices the player. Ranges are in tiles, between the centers of the collision boxes. */
export type EnemySenses = {
  range: number
  /** Not smaller than `range`, so that the enemy does not switch back and forth at the border. */
  giveUpRange: number
  /** Solid terrain and solid objects between both hide the player. */
  needsClearView: boolean
  reaction: 'turn' | 'follow'
  /** In tiles per second. Also for the way back. */
  followSpeed: number
}

/** Shows an animation of the sprite of the enemy and strikes in the steps that have a contact area. */
export type AttackAction = {
  type: 'action'
  spriteActionId: string
  /** Half hearts that the player loses. */
  damage: number
  /** The active areas by the ID of the step, with the same rules as those of an item. */
  contactAreas: Record<string, Rect>
}

/** The enemy stands still. The duration is in milliseconds. */
export type AttackPause = { type: 'pause'; duration: number }

export type EnemyAttack = {
  id: string
  name: string
  /** The largest free distance between the collision boxes at which the attack starts, in tiles. */
  range: number
  /** In milliseconds, from the end of the sequence. */
  cooldown: number
  /** Runs in this order. */
  sequence: Array<AttackAction | AttackPause>
}

/** When a placed object or a one-time event goes back to how it was. "Room" is the map. */
export type ResetBehavior = 'never' | 'on_room_exit' | 'on_group_exit' | 'on_respawn'

/** When a defeated enemy is back. The same moments as for the reset of objects. */
export type EnemyReturn = 'never' | 'on_room_exit' | 'on_respawn'

/** Enemy types that were stored before a setting existed do not have it. */
export type EnemyConfig = {
  /** In tiles per second. */
  moveSpeed: number | null
  collisionBox: CollisionBox | null
  movement: EnemyMovement | null
  /** Half hearts that the player loses. 0 if the enemy only blocks. */
  touchDamage: number | null
  hitPoints: number | null
  /** Contact tags that do not hurt the enemy. All others take the damage of the item from the hit points. */
  immuneTags: string[] | null
  /** Null if the enemy does not notice the player. */
  senses: EnemySenses | null
  /** The first one that is possible is used. Without senses, none is. */
  attacks: EnemyAttack[] | null
  /** Replaces sounds of the project. */
  sounds?: ProjectSounds | null
  /** What it can leave when it is defeated. */
  drops?: DropChances | null
}

/** Template for the enemies on the maps of a project. */
export type EnemyType = {
  id: string
  projectId: number
  spriteId: number
  name: string
  config: EnemyConfig
  createdAt: string
  updatedAt: string
}

export type EnemyTypeRequest = {
  name: string
  spriteId: number
  config: { [Setting in Exclude<keyof EnemyConfig, 'senses'>]: NonNullable<EnemyConfig[Setting]> } & Pick<EnemyConfig, 'senses'>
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
  contactReactions?: ContactReactions
  /** What a destroyed object can leave, from its tile. */
  drops?: DropChances
}
export type PushDirections = {
  up: boolean
  down: boolean
  left: boolean
  right: boolean
}

// Condition under which an object broadcasts its trigger ID.
export type TriggerCondition = 'on_pushed' | 'on_touched' | 'on_interact' | 'on_state_change' | 'on_collected'

export type TriggerEmitter = {
  triggerId: string       // unique per map, only enemies can share one
  condition: TriggerCondition
}

export type TriggerListener = {
  triggerId: string       // references an emitter on the same map
  /** The object waits for all of these too, in any order. Read all IDs with `listenedTriggerIds`. */
  furtherTriggerIds?: string[]
  targetStateId?: string  // stateful objects: transition to this state on trigger
  /** The object is not there at the start and appears with the trigger. Replaces the reactions of its states. */
  spawns?: boolean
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
  /** Replaces the sound of the project for what happens. */
  sound?: SoundChoice | null
}

/** What starts the transitions of a placed object. */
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
  /** What the object says with the interaction "talk". */
  dialogue?: string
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
  /** For all transitions of the tile. Without it, they never start. */
  transitionRule?: TransitionRule
  /** Only in older objects, by transition ID. Used until the object gets a `transitionRule`. */
  transitionRules?: Record<string, TransitionRule>
  /**
   * When the object goes back to how it was placed: its position, state and loot. "Room" is the map.
   * Not used for destructible objects, see `effectiveResetBehavior`.
   */
  resetBehavior?: ResetBehavior
  /** Replaces the reset behavior of its destructible tile. Without it, the object follows the tile. */
  resetOverride?: ResetBehavior | null
  /** Replaces the chances of its tile. Without them, it follows the tile. */
  drops?: DropChances | null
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
  /** The server keeps the stored ones if they are not sent. */
  enemies?: PlacedEnemy[]
  /** The server keeps the stored ones if they are not sent. */
  npcs?: PlacedNpc[]
  /** The server keeps the stored ones if they are not sent. */
  phases?: PhaseEdits[]
  spawnPoint: SpawnPoint | null
  /** The version that the changes are based on. */
  version: number
}

export type EventRequest = {
  name: string
  x: number
  y: number
  type: EventType
  iconTile: IconTile | null
  properties: Record<string, unknown>
}
