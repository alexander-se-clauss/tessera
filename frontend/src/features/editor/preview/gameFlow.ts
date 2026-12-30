import { completeEnemyConfig } from '../model/enemies'
import { eventActivation, eventTriggerIds } from '../model/eventActivation'
import { objectIsPresent } from '../model/objectSolidity'
import { npcMessage } from '../model/npcs'
import type { SpriteDefinition } from '../model/sprite'
import { resolveMap } from '../model/phases'
import type { StoryPhase } from '../model/story'
import { storySourceProblem } from '../model/storyEvent'
import { firedTriggerIds, listenedTriggerIds } from '../model/triggerIds'
import type { EnemyType, EntryPoint, GameMap, MapEvent, MapObject, ObjectType, SelectedCell, Tileset } from '../model/types'
import { type PlayerBoxes, standingPosition, walkingAreaOf } from '../model/walkingArea'
import { eventsInCell, returnActivation, returnWarp, returnWarpsOn, warpDestination, type WarpDestination } from '../model/warp'
import { Actor } from './engine/Actor'
import { CollisionMap } from './engine/CollisionMap'
import { canEnter } from './engine/mapCrossing'
import { ObjectCollisionMap } from './engine/ObjectCollisionMap'
import type { TileHitboxMap } from './engine/types'
import { mapWithTileSize } from './runtimeTiles'

export type StartProblem = 'missing_map' | 'outside' | 'stuck' | 'npc'

type PlayerSpace = {
  tilesets: Tileset[]
  tileHitboxes: TileHitboxMap
  /** Null without a player configuration. Then nothing counts as blocked, because the size of the player is unknown. */
  playerBoxes: PlayerBoxes | null
}

/** Something that the creator should repair. A blocker keeps the preview from starting at Game Start. */
export type FlowProblem = {
  key: string
  severity: 'blocker' | 'warning'
  title: string
  text: string
  /** Where to repair it. Null if there is no such place. */
  place: { mapId: number; eventId?: number; objectId?: string; npc?: { id: string; phaseId: string | null } } | null
}

type ProjectContent = PlayerSpace & {
  maps: GameMap[]
  /** By map ID. Maps without an entry are not checked, because their events are not known. */
  events: ReadonlyMap<number, MapEvent[]>
  /** From `resolveObjectTypes`. */
  objectTypes: ObjectType[]
  enemyTypes: EnemyType[]
  gameStart: EntryPoint | null
  storyPhases: StoryPhase[]
}

const START_PROBLEMS: Record<StartProblem, string> = {
  missing_map: 'Its map no longer exists.',
  outside: 'It is outside of its map.',
  stuck: 'The player would be stuck in solid terrain.',
  npc: 'An NPC is in the same place, so the player would be stuck.',
}

/** Why the game cannot start at the position, with the collision rules of the preview. */
export function findStartProblem(start: SelectedCell, map: GameMap | undefined, { tilesets, tileHitboxes, playerBoxes }: PlayerSpace): StartProblem | null {
  if (!map) return 'missing_map'
  if (!isInMap(start, map)) return 'outside'
  if (!playerBoxes) return null
  const sized = mapWithTileSize(map, tilesets)
  const { player, position } = playerOn(start, sized, playerBoxes)
  const isStuck = (map: GameMap) => player.isBlockedAt(position.x, position.y, new CollisionMap(map, tileHitboxes), NO_OBJECTS)
  if (isStuck({ ...sized, npcs: [] })) return 'stuck'
  return isStuck(sized) ? 'npc' : null
}

/** Everything in the project that breaks the way through the game, blockers first. */
export function findFlowProblems(content: ProjectContent): FlowProblem[] {
  const { maps, events } = content
  const problems = findGameStartProblems(content)
  const allEvents = [...events.values()].flat()
  for (const map of maps) {
    const mapEvents = events.get(map.id)
    if (!mapEvents) continue
    // Events are the same in all phases, so what they wait for can be sent in any of them.
    const inPhases = [null, ...content.storyPhases.map(({ id }) => id)].map((id) => resolveMap(map, content.storyPhases, id))
    for (const event of mapEvents) {
      const place = { mapId: map.id, eventId: event.id }
      const title = titleAt(event.name, map, event)
      const warpText = event.type === 'warp' ? warpProblem(event, content) : null
      if (warpText) problems.push({ key: `warp:${event.id}`, severity: 'warning', title, text: warpText, place })
      const storyText = event.type === 'advance_story' ? storySourceProblem(event.properties, content.storyPhases) : null
      if (storyText) problems.push({ key: `story:${event.id}`, severity: 'warning', title, text: storyText, place })
      const returnText = returnProblem(event, allEvents, content)
      if (returnText) problems.push({ key: `return:${event.id}`, severity: 'warning', title, text: `Return trip: ${returnText}`, place })
      if (eventActivation(event.properties) === 'on_all_defeated' && inPhases.every(({ enemies }) => enemies.length === 0)) {
        problems.push({ key: `event:${event.id}`, severity: 'warning', title, text: 'Runs when all enemies are defeated, but this map has none.', place })
      }
      if (eventActivation(event.properties) !== 'on_trigger') continue
      const otherEvents = mapEvents.filter(({ id }) => id !== event.id)
      const sent = inPhases.flatMap(({ objects, enemies }) => firedTriggerIds(objects, otherEvents, enemies))
      const triggerText = triggerProblem(eventTriggerIds(event.properties), sent)
      if (triggerText) problems.push({ key: `event:${event.id}`, severity: 'warning', title, text: triggerText, place })
    }
    problems.push(...findSilentNpcs(map, mapEvents, content.storyPhases))
    for (const object of map.objects) {
      const waitsFor = objectTriggerIds(object)
      if (!waitsFor) continue
      const text = triggerProblem(waitsFor, firedTriggerIds(map.objects.filter(({ id }) => id !== object.id), mapEvents, map.enemies))
      const name = content.objectTypes.find(({ id }) => String(id) === String(object.objectTypeId))?.name ?? 'Object'
      if (text) problems.push({ key: `object:${map.id}:${object.id}`, severity: 'warning', title: titleAt(name, map, object), text, place: { mapId: map.id, objectId: object.id } })
    }
  }
  return problems
}

/** NPCs with a message that they cannot say, each in the first phase with this link. */
function findSilentNpcs(map: GameMap, events: MapEvent[], storyPhases: StoryPhase[]): FlowProblem[] {
  const found = new Map<string, FlowProblem>()
  for (const phase of [null, ...storyPhases]) {
    for (const npc of resolveMap(map, storyPhases, phase?.id ?? null).npcs ?? []) {
      const key = `npc:${map.id}:${npc.id}:${npc.messageId}`
      if (npc.messageId == null || npcMessage(npc, events) || found.has(key)) continue
      const reason = events.some(({ id }) => id === npc.messageId) ? 'Its message does not run with the action key' : 'Its message was deleted'
      found.set(key, {
        key, severity: 'warning', title: titleAt('NPC', map, npc), text: `${phase ? `From ${phase.name} on: ` : ''}${reason}, so the NPC is silent.`,
        place: { mapId: map.id, npc: { id: npc.id, phaseId: phase?.id ?? null } },
      })
    }
  }
  return [...found.values()]
}

function findGameStartProblems(content: ProjectContent): FlowProblem[] {
  const { gameStart, maps, objectTypes } = content
  const problem = { key: 'start', severity: 'blocker' as const }
  if (!gameStart) return [{ ...problem, title: 'No Game Start', text: 'Choose Game Start and click the tile where the player starts.', place: null }]
  const map = maps.find(({ id }) => id === gameStart.mapId)
  const place = map ? { mapId: map.id } : null
  const title = map ? titleAt('Game Start', map, gameStart) : 'Game Start'
  const reason = findStartProblem(gameStart, map, content)
  if (reason) return [{ ...problem, title, text: START_PROBLEMS[reason], place }]
  if (!map || !content.playerBoxes) return []
  const sized = mapWithTileSize(map, content.tilesets)
  // Without terrain and NPCs, which were checked before.
  const { player, position } = playerOn(gameStart, sized, content.playerBoxes)
  const isOnObject = player.isBlockedAt(
    position.x, position.y, new CollisionMap({ ...sized, layers: [], npcs: [] }, content.tileHitboxes), objectsAtStart(sized, objectTypes),
  )
  return isOnObject
    ? [{ key: 'start', severity: 'warning', title, text: 'A solid object is in the same place.', place }]
    : []
}

function warpProblem({ properties }: MapEvent, content: ProjectContent): string | null {
  const target = warpDestination(properties.destination)
  // Without a destination, older warps run their interaction.
  if (!target) return properties.interaction ? null : 'It has no destination.'
  return arrivalProblem(target, content)
}

/** Only for bidirectional warps. Without a place to return from, the destination itself is the problem. */
function returnProblem(event: MapEvent, allEvents: MapEvent[], content: ProjectContent): string | null {
  const back = returnWarp(event)
  const map = back && content.maps.find(({ id }) => id === back.mapId)
  if (!map || !isInMap(back, map)) return null
  const source = { mapId: event.mapId, x: event.x, y: event.y }
  const blocked = arrivalProblem(source, content)
  if (blocked) return blocked
  const onMap = [...returnWarpsOn(map.id, allEvents), ...(content.events.get(map.id) ?? [])]
  const used = eventsInCell(onMap, back, returnActivation(event.properties))
  const target = warpDestination((used.back ?? used.placed)?.properties.destination)
  const leadsBack = target?.mapId === source.mapId && target.x === source.x && target.y === source.y
  return leadsBack ? null : `Another warp on the arrival tile is used instead: ${map.name}, col ${back.x}, row ${back.y}.`
}

function arrivalProblem(target: WarpDestination, content: ProjectContent): string | null {
  const map = content.maps.find(({ id }) => id === target.mapId)
  if (!map) return 'The destination map no longer exists.'
  const cell = `${map.name}, col ${target.x}, row ${target.y}`
  if (!isInMap(target, map)) return `The arrival is outside of the map: ${cell}.`
  if (!content.playerBoxes) return null
  const { player, position } = playerOn(target, map, content.playerBoxes)
  const canArriveOn = (changes: Partial<GameMap>) => canEnter(player, position, { ...map, objects: [], ...changes }, content.tileHitboxes, new Map())
  if (!canArriveOn({ npcs: [] })) return `Solid terrain or the border blocks the arrival: ${cell}.`
  if (!canArriveOn({})) return `An NPC blocks the arrival: ${cell}.`
  const enemies = map.enemies.flatMap(({ enemyTypeId, x, y }) => {
    const type = content.enemyTypes.find(({ id }) => id === enemyTypeId)
    if (!type) return []
    const { width, height } = completeEnemyConfig(type.config).collisionBox
    return [{ collisionBox: { x: x * map.tileWidth, y: y * map.tileHeight, width, height } }]
  })
  const types = new Map(content.objectTypes.map((type) => [String(type.id), type]))
  if (canEnter(player, position, { ...map, objects: presentObjects(map, content.objectTypes) }, content.tileHitboxes, types, enemies)) return null
  return `An object or enemy can block the arrival, depending on the game: ${cell}.`
}

/** Null if the object waits for nothing. Empty if it should, but no trigger is chosen. */
function objectTriggerIds({ properties }: MapObject): string[] | null {
  if (properties.listener) return listenedTriggerIds(properties.listener)
  const { respondsToTriggerId } = properties as { respondsToTriggerId?: unknown }
  return typeof respondsToTriggerId === 'string' && respondsToTriggerId ? [respondsToTriggerId] : null
}

function triggerProblem(waitsFor: string[], sent: string[]): string | null {
  if (waitsFor.length === 0) return 'It waits for a trigger, but none is chosen.'
  const missing = waitsFor.filter((id) => !sent.includes(id))
  return missing.length > 0 ? `It waits for a trigger that nothing on this map sends: ${missing.join(', ')}.` : null
}

const titleAt = (name: string, map: GameMap, { x, y }: SelectedCell) => `${name} · ${map.name}, col ${x}, row ${y}`

const isInMap = ({ x, y }: SelectedCell, { width, height }: GameMap) => x >= 0 && y >= 0 && x < width && y < height

/** Objects that spawn are not there when the map is entered for the first time. */
const presentObjects = (map: GameMap, objectTypes: ObjectType[]) => map.objects.filter((object) => (
  !object.properties.listener?.spawns && objectIsPresent(object, objectTypes.find(({ id }) => String(id) === String(object.objectTypeId)))
))

const objectsAtStart = (map: GameMap, objectTypes: ObjectType[]) => (
  new ObjectCollisionMap(presentObjects(map, objectTypes), new Map(objectTypes.map((type) => [String(type.id), type])))
)

const NO_OBJECTS = new ObjectCollisionMap([], new Map())

/** Only for collisions. */
const NO_SPRITE: SpriteDefinition = {
  id: '', projectId: '', name: '', imageUrl: '', blockedColors: [], actions: [], states: [], baseFrameWidth: 0, baseFrameHeight: 0, columns: 0, rows: 0, createdAt: '', updatedAt: '',
}
/** The player and its position on a cell. */
function playerOn(cell: SelectedCell, map: GameMap, boxes: PlayerBoxes) {
  const walkingArea = walkingAreaOf(boxes)
  return {
    player: new Actor({ sprite: NO_SPRITE, collisionBox: boxes.collisionBox, walkingArea, tileW: map.tileWidth, tileH: map.tileHeight }),
    position: standingPosition(cell, walkingArea, map),
  }
}
