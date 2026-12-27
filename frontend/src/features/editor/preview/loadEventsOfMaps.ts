import type { MapEvent } from '../model/types'

/** The saved events of the maps. Rejects if one of the requests fails, but a map that was deleted in the meantime has none. */
export async function loadEventsOfMaps(mapIds: number[], authToken: string | null, signal: AbortSignal): Promise<MapEvent[]> {
  const lists = await Promise.all(mapIds.map(async (mapId) => {
    const response = await fetch(`/api/maps/${mapId}/events`, {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      signal,
    })
    if (response.status === 404) return []
    if (!response.ok) throw new Error(`The events of map ${mapId} could not be loaded.`)
    return await response.json() as MapEvent[]
  }))
  return lists.flat()
}
