import { useEffect, useMemo, useRef, useState } from 'react'
import { useAppStore } from '../../../app/hooks'
import { useCreateObjectTypeMutation } from '../api/editorApi'
import { selectActiveProjectId } from '../model/editorSlice'
import { resolveObjectTypeStates } from '../model/objectSolidity'
import { objectTypeRequestForTile } from '../model/placement'
import type { ObjectType, Tileset } from '../model/types'
import { objectTypeForTile } from '../model/utils'

type UseObjectTypesParams = {
  serverObjectTypes: ObjectType[]
  environmentTilesets: Tileset[]
  activeProjectId: number | null
}

/** The object types of the project. The only place that creates one for a tile without a type. */
export function useObjectTypes({ serverObjectTypes, environmentTilesets, activeProjectId }: UseObjectTypesParams) {
  /** Created types, until the list of the server contains them. */
  const [localObjectTypes, setLocalObjectTypes] = useState<ObjectType[]>([])
  /** Running and successful requests by project, tileset and tile, so that a tile gets only one object type. */
  const requestsRef = useRef(new Map<string, Promise<ObjectType>>())
  const store = useAppStore()
  const [createObjectType] = useCreateObjectTypeMutation()

  // Every cell of the map gets this list, so it must stay the same while painting.
  const objectTypes: ObjectType[] = useMemo(() => resolveObjectTypeStates([
    ...serverObjectTypes,
    ...localObjectTypes.filter((local) => !serverObjectTypes.some((server) => String(server.id) === String(local.id))),
  ], environmentTilesets), [environmentTilesets, localObjectTypes, serverObjectTypes])

  useEffect(() => {
    setLocalObjectTypes([])
  }, [activeProjectId])

  const createForTile = async (projectId: number, tilesetId: number, tileIndex: number) => {
    const tileset = environmentTilesets.find((candidate) => candidate.id === tilesetId)
    const created = await createObjectType({ projectId, body: objectTypeRequestForTile(tileset, tilesetId, tileIndex) }).unwrap()
    if (selectActiveProjectId(store.getState()) !== projectId) return created
    setLocalObjectTypes((current) => (
      current.some((objectType) => String(objectType.id) === String(created.id)) ? current : [...current, created]
    ))
    return created
  }

  /** Returns the type of the tile and creates it if needed. Null without a project, tileset or tile. Rejects if the request fails. */
  const ensureObjectType = async (tilesetId: number | null, tileIndex: number | null): Promise<ObjectType | null> => {
    if (!activeProjectId || tilesetId == null || tileIndex == null) return null
    const existing = objectTypeForTile(objectTypes, tilesetId, tileIndex)
    if (existing) return existing
    const requests = requestsRef.current
    const key = `${activeProjectId}:${tilesetId}:${tileIndex}`
    const sharedRequest = requests.get(key)
    if (sharedRequest) return sharedRequest
    const request = createForTile(activeProjectId, tilesetId, tileIndex)
    requests.set(key, request)
    try {
      return await request
    } catch (error) {
      requests.delete(key)
      throw error
    }
  }

  return { objectTypes, ensureObjectType }
}
