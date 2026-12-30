import { playableDialog } from '../../model/dialog'
import { spokenMessageIds } from '../../model/npcs'
import { resolveMap } from '../../model/phases'
import type { StoryPhase } from '../../model/story'
import type { GroupNeighbors, MapEvent, MapObject } from '../../model/types'
import { changeObjects, type EnemyChanges, findEnemyChanges, hasSamePlacements, type ObjectChanges } from './phaseChange'
import type { LoadedMap, NeighborCacheKey, ScreenTransitionDirection } from './types'

/** What a new phase of the story has changed on a loaded map. */
export type MapPhaseChange = { map: LoadedMap; objects: ObjectChanges; enemies: EnemyChanges }

export class PreviewMapLoader {
  readonly initialMap: LoadedMap
  private readonly authToken: string | null
  private abortController = new AbortController()
  private readonly mapCache = new Map<number, LoadedMap>()
  /** The loaded maps as they are saved: in the built-in phase, with the edits of all others. */
  private readonly savedMaps = new Map<number, LoadedMap>()
  private readonly storyPhases: StoryPhase[]
  private currentPhaseId: string | null = null
  private readonly initialObjectsByMap = new Map<number, MapObject[]>()
  private readonly eventCache = new Map<number, MapEvent[]>()
  private readonly neighborCache = new Map<NeighborCacheKey, GroupNeighbors>()
  private readonly collectedObjectIdsByMap = new Map<number, Set<string>>()

  constructor(map: LoadedMap, events: MapEvent[], authToken: string | null, storyPhases: readonly StoryPhase[] = []) {
    this.storyPhases = [...storyPhases]
    this.authToken = authToken
    this.initialMap = this.addToCache(cloneLoadedMap(map))
    this.eventCache.set(this.initialMap.id, cloneEvents(events))
  }

  /** Cancels all requests. Pending and later calls that need one reject and leave the caches as they are. */
  cancel(): void {
    this.abortController.abort()
  }

  /** Discard pending travel while keeping the maps of a run that can be resumed. */
  cancelTravel(): void {
    this.abortController.abort()
    this.abortController = new AbortController()
  }

  eventsFor(mapId: number): MapEvent[] {
    return this.eventCache.get(mapId) ?? []
  }

  /** All maps that the preview has loaded, with their changes. */
  loadedMaps(): LoadedMap[] {
    return [...this.mapCache.values()]
  }

  /** The phase of the story in which all loaded maps are. Null for the built-in one. */
  get phaseId(): string | null {
    return this.currentPhaseId
  }

  /** Brings all loaded maps to the phase and returns those that it changes. Everything else on them stays as it is in the game. */
  enterPhase(phaseId: string | null): MapPhaseChange[] {
    const previousId = this.currentPhaseId
    this.currentPhaseId = phaseId
    return this.loadedMaps().flatMap((map) => {
      const saved = this.savedMaps.get(map.id)!
      const before = resolveMap(saved, this.storyPhases, previousId)
      const after = resolveMap(saved, this.storyPhases, phaseId)
      if (hasSamePlacements(before, after)) return []
      const initial = preparedObjects(after)
      const { objects, changes } = changeObjects(map.objects ?? [], preparedObjects(before), initial)
      this.initialObjectsByMap.set(map.id, initial)
      map.objects = objects
      map.enemies = after.enemies
      map.npcs = after.npcs
      return [{ map, objects: changes, enemies: findEnemyChanges(before.enemies, after.enemies) }]
    })
  }

  /** The messages that NPCs of the map say in any phase. */
  spokenMessages(mapId: number): ReadonlySet<number> {
    const saved = this.savedMaps.get(mapId)
    return saved ? spokenMessageIds(saved) : new Set()
  }

  /** The objects as they are placed in the current phase, from which a reset starts. They must not be changed. */
  initialObjects(mapId: number): MapObject[] {
    return this.initialObjectsByMap.get(mapId) ?? []
  }

  markCollected(mapId: number, objectId: string): void {
    let ids = this.collectedObjectIdsByMap.get(mapId)
    if (!ids) {
      ids = new Set()
      this.collectedObjectIdsByMap.set(mapId, ids)
    }
    ids.add(objectId)
  }

  /** After an object came back. */
  unmarkCollected(mapId: number, objectId: string): void {
    this.collectedObjectIdsByMap.get(mapId)?.delete(objectId)
  }

  async resolveNeighborId(map: LoadedMap, direction: ScreenTransitionDirection): Promise<number | null> {
    if (map.mapGroupId === null || map.gridCol === null || map.gridRow === null) return null

    const key: NeighborCacheKey = `${map.mapGroupId}:${map.gridCol}:${map.gridRow}`
    let neighbors = this.neighborCache.get(key)
    if (!neighbors) {
      const response = await this.fetchJson<GroupNeighbors>(
        `/api/map-groups/${map.mapGroupId}/neighbors?col=${map.gridCol}&row=${map.gridRow}`,
      )
      if (!response) return null
      neighbors = response
      this.neighborCache.set(key, neighbors)
    }

    return neighbors[direction]?.mapId ?? null
  }

  async loadMap(mapId: number, requireEvents = false): Promise<LoadedMap | null> {
    const cached = this.mapCache.get(mapId)
    if (cached) return cached

    const map = await this.fetchJson<LoadedMap>(`/api/maps/${mapId}`)
    if (map) {
      const events = await this.fetchJson<MapEvent[]>(`/api/maps/${map.id}/events`)
      if (requireEvents && !events) return null
      // A cancelled crossing can load the same map at the same time. The player may already be on the first copy.
      const loadedMeanwhile = this.mapCache.get(mapId)
      if (loadedMeanwhile) return loadedMeanwhile
      this.eventCache.set(map.id, cloneEvents(events ?? []))
      return this.addToCache(map)
    }
    return null
  }

  /** Returns the map as it is in the current phase. */
  private addToCache(saved: LoadedMap): LoadedMap {
    const resolved = resolveMap(saved, this.storyPhases, this.currentPhaseId)
    const collectedIds = this.collectedObjectIdsByMap.get(saved.id)
    const objects = preparedObjects(resolved).filter(({ id }) => !collectedIds?.has(id))
    const map: LoadedMap = { ...resolved, objects }
    this.savedMaps.set(saved.id, saved)
    this.mapCache.set(saved.id, map)
    this.initialObjectsByMap.set(saved.id, structuredClone(objects))
    return map
  }

  private async fetchJson<T>(url: string): Promise<T | null> {
    const { signal } = this.abortController
    signal.throwIfAborted()
    const response = await fetch(url, {
      headers: this.authToken ? { Authorization: `Bearer ${this.authToken}` } : undefined,
      signal,
    })
    const data = response.ok ? (await response.json()) as T : null
    // A response can arrive in the same moment as the cancellation.
    signal.throwIfAborted()
    return data
  }
}

/**
 * Older objects have only a current state. It is remembered as the initial one, because it changes in the preview.
 * Objects that spawn are not there at first, also after a reset.
 */
function preparedObjects(map: Partial<Pick<LoadedMap, 'objects'>>): MapObject[] {
  const objects = structuredClone(map.objects ?? [])
  for (const { properties } of objects) {
    if (properties?.currentState) properties.initialStateId ??= properties.currentState
    if (properties?.listener?.spawns) properties.visible = false
  }
  return objects
}

function cloneLoadedMap<T extends LoadedMap>(map: T): T {
  return structuredClone(map)
}

/** Without a broken dialog, a message shows its plain text. */
function cloneEvents(events: MapEvent[]): MapEvent[] {
  return structuredClone(events).map((event) => {
    if (event.type !== 'message' || event.properties.dialog == null || playableDialog(event.properties)) return event
    return { ...event, properties: { ...event.properties, dialog: null } }
  })
}
