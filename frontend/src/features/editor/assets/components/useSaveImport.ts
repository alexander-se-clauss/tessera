import type { Dispatch, SetStateAction } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import {
  useAddTilesToTilesetMutation,
  useCreateObjectTypeMutation,
  useUpdateObjectTypeMutation,
  type useUpdateTilesetGroupsMutation,
} from '../../api/editorApi'
import type { ExtractedTile, ObjectType, Tileset } from '../../model/types'
import { slotForTileIndex, stripImportOffsets } from './tilesetImportUtils'
import type { GroupDraft, ObjectStateDraftDef, ObjectStateTransitionDraft, ObjectTypeDraft, TileOverride } from './types'

type SaveImportOptions = {
  projectId: number
  availableTilesets: Tileset[]
  targetTileset: Tileset | null
  selectedDestinationTilesetId: number | ''
  file: File | null
  gridW: number
  gridH: number
  groups: GroupDraft[]
  syntheticTiles: ExtractedTile[]
  objectDrafts: ObjectTypeDraft[]
  existingObjectTypes: ObjectType[]
  updateTilesetGroups: ReturnType<typeof useUpdateTilesetGroupsMutation>[0]
  setError: Dispatch<SetStateAction<string | null>>
  onClose: () => void
  onImported: (tilesetId: number) => void
}

/** Saves all tiles, groups and object types at once. */
export function useSaveImport({
  projectId,
  availableTilesets,
  targetTileset,
  selectedDestinationTilesetId,
  file,
  gridW,
  gridH,
  groups,
  syntheticTiles,
  objectDrafts,
  existingObjectTypes,
  updateTilesetGroups,
  setError,
  onClose,
  onImported,
}: SaveImportOptions) {
  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const [addTilesToTileset, { isLoading: isAddingTiles }] = useAddTilesToTilesetMutation()
  const [createObjectType] = useCreateObjectTypeMutation()
  const [updateObjectType] = useUpdateObjectTypeMutation()

  const handleDone = async () => {
    try {
      setError(null)
      let importedTilesetId: number | null = null
      const selectedTilesets = targetTileset
        ? [targetTileset]
        : availableTilesets.filter((tileset) => tileset.id === selectedDestinationTilesetId)
      for (const tileset of selectedTilesets) {
        const assignedGroups = groups.filter((group) => group.tileRefs.length > 0)
        if (assignedGroups.length === 0) continue
        const assignedTerrainGroups = assignedGroups.filter((group) => String(group.metadata.systemRole) !== 'objects' && group.name !== 'Objects')
        const assignedObjectGroup = assignedGroups.find((group) => String(group.metadata.systemRole) === 'objects' || group.name === 'Objects') ?? null
        const tileOverridesById = new Map<number, TileOverride>()
        for (const group of assignedGroups) {
          const tileOverrides = (group.metadata.tileOverrides ?? {}) as Record<string, TileOverride>
          for (const [tileId, override] of Object.entries(tileOverrides)) {
            tileOverridesById.set(Number(tileId), override)
          }
        }
        const frameTileIdsForOverride = (override: TileOverride | undefined) => {
          if (!override) return []
          if (override.animationFrames?.length) return override.animationFrames.map((frame) => frame.tileId)
          return override.animationFrameTileIds ?? []
        }
        const requiredSourceTileIds = Array.from(new Set(assignedGroups.flatMap((group) =>
          group.tileRefs.flatMap((ref) => [ref.tileId, ...frameTileIdsForOverride(tileOverridesById.get(ref.tileId))]),
        )))
        const newSourceTiles = requiredSourceTileIds
          .map((tileId) => syntheticTiles.find((candidate) => candidate.id === tileId))
          .filter((tile): tile is ExtractedTile => tile != null && !String(tile.hash).startsWith('existing-'))

        if (newSourceTiles.length > 0 && !file) {
          setError('Choose a source PNG before adding new tiles or animation frames.')
          return
        }

        const tileInstructions = assignedGroups.flatMap((group) => {
          const tileOverrides = (group.metadata.tileOverrides ?? {}) as Record<string, TileOverride>
          return group.tileRefs
            .filter((ref) => {
              const tile = syntheticTiles.find((candidate) => candidate.id === ref.tileId)
              return tile && !String(tile.hash).startsWith('existing-')
            })
            .map((ref) => {
              const tile = syntheticTiles.find((candidate) => candidate.id === ref.tileId)
              const occurrence = tile?.sourceOccurrences[0]
              const override = tileOverrides[String(ref.tileId)] ?? {}
              const sequenceFrames = override.animationFrames?.length
                ? override.animationFrames
                : [ref.tileId, ...(override.animationFrameTileIds ?? [])].map((tileId) => {
                    const frameTile = syntheticTiles.find((candidate) => candidate.id === tileId)
                    return frameTile ? { tileId, tileIndex: frameTile.index, x: 0, y: 0 } : null
                  }).filter((frame): frame is NonNullable<typeof frame> => frame != null)
              const frameTiles = sequenceFrames
                .map((frame) => ({
                  frame,
                  tile: syntheticTiles.find((candidate) => candidate.id === frame.tileId),
                }))
                .filter((candidate): candidate is { frame: typeof sequenceFrames[number]; tile: ExtractedTile } => candidate.tile != null && !String(candidate.tile.hash).startsWith('existing-'))
              return {
                clientId: String(ref.tileId),
                sourceX: (occurrence?.x ?? 0) + Number(override.sourceOffsetX ?? 0),
                sourceY: (occurrence?.y ?? 0) + Number(override.sourceOffsetY ?? 0),
                width: gridW,
                height: gridH,
                blockedColors: override.blockedColors ?? [],
                deletedPixels: override.deletedPixels ?? [],
                animated: frameTiles.length > 1,
                frameDuration: Number(override.animationFrameDuration ?? 120),
                frames: frameTiles.length > 1
                  ? frameTiles.map(({ frame, tile: frameTile }) => {
                      const frameOccurrence = frameTile.sourceOccurrences[0]
                      const frameOverride = tileOverrides[String(frameTile.id)] ?? {}
                      return {
                        sourceX: (frameOccurrence?.x ?? 0) + Number(frameOverride.sourceOffsetX ?? 0) + Number(frame.x ?? 0),
                        sourceY: (frameOccurrence?.y ?? 0) + Number(frameOverride.sourceOffsetY ?? 0) + Number(frame.y ?? 0),
                        width: gridW,
                        height: gridH,
                        blockedColors: frameOverride.blockedColors ?? [],
                        deletedPixels: frameOverride.deletedPixels ?? [],
                      }
                    })
                  : null,
              }
            })
        })
        const response = tileInstructions.length > 0 && file
          ? await addTilesToTileset({ projectId, tilesetId: tileset.id, sourceImage: file, tiles: tileInstructions }).unwrap()
          : null

        const slotByClientId = new Map(response?.addedTiles.map((tile) => [tile.clientId, `${tile.col},${tile.row}`]) ?? [])
        for (const tile of syntheticTiles) {
          if (String(tile.hash).startsWith('existing-')) {
            slotByClientId.set(String(tile.id), slotForTileIndex(tile.index, tileset))
          }
        }
        const existingGroups = (tileset.groups ?? []).filter((group) => {
          const id = String(group.id)
          return group.name !== 'Objects' && group.type !== 'object' && !assignedTerrainGroups.some((assigned) => assigned.id === id)
        }) as Array<Record<string, unknown>>
        const objectsGroup = assignedObjectGroup
          ? {
              id: 'objects',
              name: 'Objects',
              type: 'object',
              system: true,
              metadata: {
                ...assignedObjectGroup.metadata,
                tileType: 'object',
                systemRole: 'objects',
                tileOverrides: stripImportOffsets((assignedObjectGroup.metadata.tileOverrides ?? {}) as Record<string, TileOverride>),
              },
              tiles: assignedObjectGroup.tileRefs.map((ref) => slotByClientId.get(String(ref.tileId))).filter(Boolean),
            }
          : ((tileset.groups ?? []).find((group) => group.name === 'Objects' || group.type === 'object') as Record<string, unknown> | undefined) ?? null
        const nextGroups = [
          ...existingGroups,
          ...assignedTerrainGroups.map((group) => ({
            id: group.id,
            name: group.name,
            type: group.metadata.tileType ?? 'floor',
            solid: Boolean(group.metadata.solid ?? group.metadata.defaultCollision === 'solid'),
            metadata: {
              ...group.metadata,
              tileOverrides: stripImportOffsets((group.metadata.tileOverrides ?? {}) as Record<string, TileOverride>),
            },
            tiles: group.tileRefs.map((ref) => slotByClientId.get(String(ref.tileId))).filter(Boolean),
          })),
          ...(objectsGroup ? [objectsGroup] : []),
        ]

        await updateTilesetGroups({ projectId, tilesetId: tileset.id, groups: nextGroups }).unwrap()
        if (assignedObjectGroup) {
          for (const ref of assignedObjectGroup.tileRefs) {
            const slot = slotByClientId.get(String(ref.tileId))
            if (!slot) continue
            const [colRaw, rowRaw] = slot.split(',')
            const tileIndex = (Number(rowRaw) || 0) * Math.max(1, tileset.columns) + (Number(colRaw) || 0)
            const override = tileOverridesById.get(ref.tileId) ?? {}
            const existingObject = existingObjectTypes.find((objectType) => objectType.tilesetId === tileset.id && objectType.config.visual.tileIndex === tileIndex)
            const draft = objectDrafts.find((candidate) => candidate.id === `object-${ref.tileId}` || candidate.config.visual.tileIndex === tileIndex)
            const objectKind = override.objectKind ?? draft?.config.objectKind ?? existingObject?.config.objectKind ?? 'object'
            const stateDefs = assignedObjectGroup.metadata.stateDefs as ObjectStateDraftDef[] | undefined
            const stateTransitions = assignedObjectGroup.metadata.stateTransitions as ObjectStateTransitionDraft[] | undefined
            const body = {
              name: existingObject?.name ?? `Object ${tileIndex}`,
              category: objectKind === 'door'
                ? 'interactive'
                : (override.objectCategory as ObjectTypeDraft['category'] | undefined) ?? existingObject?.category ?? 'decoration',
              tilesetId: tileset.id,
              spanX: existingObject?.spanX ?? 1,
              spanY: existingObject?.spanY ?? 1,
              config: {
                visual: { tileIndex, spanX: existingObject?.spanX ?? 1, spanY: existingObject?.spanY ?? 1 },
                objectKind,
                defaultSolid: objectKind === 'door' ? true : override.solid ?? Boolean(assignedObjectGroup.metadata.solid ?? assignedObjectGroup.metadata.defaultCollision === 'solid'),
                ...(draft?.config.animation ? { animation: draft.config.animation } : {}),
                ...(draft?.config.states ? { states: draft.config.states } : {}),
                ...(draft?.config.defaultState ? { defaultState: draft.config.defaultState } : {}),
                ...(assignedObjectGroup.metadata.isStateful ? { isStateful: true } : {}),
                ...(stateDefs ? { stateDefs } : {}),
                ...(stateTransitions ? { stateTransitions } : {}),
              },
            }
            if (existingObject) {
              await updateObjectType({ id: existingObject.id, projectId, body }).unwrap()
            } else {
              await createObjectType({ projectId, body }).unwrap()
            }
          }
        }
        importedTilesetId = tileset.id
      }

      onImported(importedTilesetId ?? targetTileset?.id ?? availableTilesets[0]?.id ?? 0)
      onClose()
    } catch (saveError) {
      if (isAuthFailure(saveError)) return
      setError(getMessage(saveError))
    }
  }

  return { handleDone, isAddingTiles }
}
