import type { GroupNeighbors, MapEvent } from '../../model/types'
import type { LoadedMap, NeighborCacheKey, ScreenTransitionDirection } from './types'

export class PreviewMapLoader {
  readonly initialMap: LoadedMap
  private readonly authToken: string | null
  private readonly abortController = new AbortController()
  private readonly mapCache = new Map<number, LoadedMap>()
  private readonly eventCache = new Map<number, MapEvent[]>()
  private readonly neighborCache = new Map<NeighborCacheKey, GroupNeighbors>()
  private readonly collectedObjectIdsByMap = new Map<number, Set<string>>()

  constructor(map: LoadedMap, events: MapEvent[], authToken: string | null) {
    this.initialMap = cloneLoadedMap(map)
    this.authToken = authToken
    this.mapCache.set(this.initialMap.id, this.initialMap)
    this.eventCache.set(this.initialMap.id, cloneEvents(events))
  }

  /** Cancels all requests. Pending and later calls that need one reject and leave the caches as they are. */
  cancel(): void {
    this.abortController.abort()
  }

  eventsFor(mapId: number): MapEvent[] {
    return this.eventCache.get(mapId) ?? []
  }

  markCollected(mapId: number, objectId: string): void {
    let ids = this.collectedObjectIdsByMap.get(mapId)
    if (!ids) {
      ids = new Set()
      this.collectedObjectIdsByMap.set(mapId, ids)
    }
    ids.add(objectId)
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

  async loadMap(mapId: number): Promise<LoadedMap | null> {
    const cached = this.mapCache.get(mapId)
    if (cached) return cached

    const map = await this.fetchJson<LoadedMap>(`/api/maps/${mapId}`)
    if (map) {
      const collectedIds = this.collectedObjectIdsByMap.get(map.id)
      if (collectedIds && collectedIds.size > 0) {
        map.objects = (map.objects ?? []).filter((object) => !collectedIds.has(object.id))
      }
      const events = await this.fetchJson<MapEvent[]>(`/api/maps/${map.id}/events`)
      this.eventCache.set(map.id, cloneEvents(events ?? []))
      this.mapCache.set(map.id, map)
    }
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

function cloneLoadedMap<T extends LoadedMap>(map: T): T {
  return structuredClone(map)
}

function cloneEvents(events: MapEvent[]): MapEvent[] {
  return structuredClone(events)
}
