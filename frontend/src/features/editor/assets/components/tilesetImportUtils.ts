import { layoutSlots, placedRefs, type PlacedItem } from '../../model/groupLayout'
import { compareSlots, refSlotsOf, slotKey, slotOfTile, tileAnimations, tileOfSlot } from '../../model/tileSlots'
import type { ExtractedTile, TileGroup, TileRef, Tileset } from '../../model/types'
import type { AssetType } from '../../model/types'
import type { GroupDraft, TileOverride } from './types'
import { storedTile } from './uploadedTile'

export function normalizeGroupList(groups: GroupDraft[]): GroupDraft[] {
  return groups
}

export function mapExistingGroupToDraft(group: TileGroup): GroupDraft {
  const isObjectGroup = group.type === 'object'
  return {
    id: String(group.id),
    name: group.name,
    type: group.type as AssetType,
    tileRefs: group.tileRefs ?? [],
    metadata: {
      width: Number(group.metadata?.width ?? 1),
      height: Number(group.metadata?.height ?? 1),
      tileType: String(group.metadata?.tileType ?? (isObjectGroup ? 'object' : 'floor')),
      solid: Boolean(group.metadata?.solid ?? isObjectGroup),
      defaultCollision: String(group.metadata?.defaultCollision ?? ((group.metadata?.solid ?? isObjectGroup) ? 'solid' : 'none')),
      collisionBehavior: String(group.metadata?.collisionBehavior ?? 'group'),
      tileOverrides: (group.metadata?.tileOverrides as Record<string, TileOverride> | undefined) ?? {},
    },
  }
}

export function tilesFromTileset(tileset: Tileset): ExtractedTile[] {
  const baseSlots = baseSlotByFrameSlot(tileset)

  return Object.keys(tileset.tileMap ?? {}).sort(compareSlots).map((slot) => storedTile({
    id: tileOfSlot(slot, tileset.columns) + 1,
    slot,
    tileset,
    source: tileset.tileMap?.[slot]?.source,
    isHiddenFrame: baseSlots.has(slot),
  }))
}

/** The animated tile that each further frame belongs to. */
function baseSlotByFrameSlot(tileset: Tileset): Map<string, string> {
  return new Map(tileAnimations(tileset.tileMap).flatMap(({ slot, frameSlots }) => (
    frameSlots.slice(1).map(({ col, row }): [string, string] => [slotKey(col, row), slot])
  )))
}

// A tile that was added in the open dialog is saved with the ID that it had there.
// Its reference and the parallel slot tell which tile the settings belong to.
function resolveOverrides(group: TileGroup, draft: GroupDraft, idsBySlot: Map<string, number>) {
  const saved = draft.metadata.tileOverrides as Record<string, TileOverride>
  const unresolved = { ...group.metadata?.unresolvedTileOverrides as Record<string, TileOverride> }
  const resolved: Record<string, TileOverride> = {}
  const owners = new Map<number, string>()
  const slots = refSlotsOf(group)
  const refs = group.tileRefs ?? []
  const visible = new Set(draft.tileRefs.map((ref) => ref.tileId))
  const mapping = new Map<number, number | undefined>()
  if (refs.length === slots.length) {
    refs.forEach(({ tileId }, index) => {
      mapping.set(tileId, mapping.has(tileId) ? undefined : idsBySlot.get(slots[index]))
    })
  }
  for (const [key, override] of Object.entries(saved)) {
    const id = Number(key)
    // Without references, the settings use the ID of the slot.
    const target = refs.length ? mapping.get(id) : id
    if (target == null || !visible.has(target)) {
      unresolved[key] = override
      continue
    }
    const previous = owners.get(target)
    if (previous != null) {
      unresolved[previous] = saved[previous]
      unresolved[key] = override
      delete resolved[target]
    } else {
      owners.set(target, key)
      resolved[target] = override
    }
  }
  return {
    tileOverrides: resolved,
    ...(Object.keys(unresolved).length ? { unresolvedTileOverrides: unresolved } : {}),
  }
}

export function groupsFromTileset(tileset: Tileset, tiles: ExtractedTile[]): GroupDraft[] {
  const tileIdBySlot = new Map<string, number>()
  for (const tile of tiles) {
    tileIdBySlot.set(slotOfTile(tile.index, tileset.columns), tile.id)
  }
  const animations = animationsByTileId(tileset, tileIdBySlot)
  const baseSlots = baseSlotByFrameSlot(tileset)

  const drafts = tileset.groups
    .map((group) => {
      const visibleSlots = Array.from(new Set((group.tiles ?? []).map((slot) => baseSlots.get(slot) ?? slot)))
      const slotLayout = layoutSlots(group, visibleSlots.filter((slot) => tileIdBySlot.has(slot)))
      const withTileId = (item: PlacedItem<string>) => ({ ...item, key: tileIdBySlot.get(item.key)! })
      const hasSlots = tileset.tileMap && group.tiles
      const layout = { ...slotLayout, items: slotLayout.items.map(withTileId), unplaced: slotLayout.unplaced.map(withTileId) }
      const draft = mapExistingGroupToDraft({ ...group, tileRefs: [
        ...layout.items.map(({ key, x, y }) => ({ tileId: key, x, y })),
        ...layout.unplaced.map(({ key, x, y }) => ({ tileId: key, x, y, unplaced: true })),
      ] })
      if (hasSlots) {
        Object.assign(draft.metadata, resolveOverrides(group, draft, tileIdBySlot))
      }
      return {
        ...draft,
        metadata: {
          ...draft.metadata,
          width: layout.width,
          height: layout.height,
          tileOverrides: withStoredAnimations(
            draft.metadata.tileOverrides as Record<string, TileOverride>,
            draft.tileRefs.map(({ tileId }) => tileId),
            animations,
          ),
        },
      }
    })
    .map((draft) => withPixelSettings(draft, tileset, tiles))

  return normalizeGroupList(drafts)
}

/** The slots decide which frames a tile has, as in the preview. */
function withStoredAnimations(saved: Record<string, TileOverride>, tileIds: number[], animations: Map<number, TileOverride>): Record<string, TileOverride> {
  const overrides = Object.fromEntries(Object.entries(saved).map(([tileId, override]) => {
    const next = { ...override }
    delete next.animationFrames
    return [tileId, next]
  }))
  for (const tileId of tileIds) {
    const animation = animations.get(tileId)
    if (animation) overrides[tileId] = { ...overrides[tileId], ...animation }
  }
  return overrides
}

/** Adds the pixel settings that are stored with the slots of the tiles, their animation frames and state sprites. */
function withPixelSettings(draft: GroupDraft, tileset: Tileset, tiles: ExtractedTile[]): GroupDraft {
  const overrides = draft.metadata.tileOverrides as Record<string, TileOverride>
  const usedIds = new Set(draft.tileRefs.flatMap(({ tileId }) => [tileId, ...overrides[tileId]?.animationFrames?.map((frame) => frame.tileId) ?? []]))
  const usedIndexes = new Set(draft.tileRefs.flatMap(({ tileId }) => (overrides[tileId]?.stateDefs ?? []).map((state) => state.sprite?.tileIndex)))
  const tileOverrides = { ...overrides }
  for (const { id, index } of tiles) {
    if (!usedIds.has(id) && !usedIndexes.has(index)) continue
    const { blockedColors, deletedPixels } = tileset.tileMap?.[slotOfTile(index, tileset.columns)] ?? {}
    if (!blockedColors && !deletedPixels) continue
    tileOverrides[id] = { ...tileOverrides[id], blockedColors: blockedColors ?? [], deletedPixels: deletedPixels ?? [] }
  }
  return { ...draft, metadata: { ...draft.metadata, tileOverrides } }
}

function animationsByTileId(tileset: Tileset, tileIdBySlot: Map<string, number>): Map<number, TileOverride> {
  return new Map(tileAnimations(tileset.tileMap).map(({ slot, frameSlots, frameDuration }): [number, TileOverride] => [
    tileIdBySlot.get(slot)!,
    {
      animationFrames: frameSlots.flatMap(({ col, row }) => {
        const frameSlot = slotKey(col, row)
        const tileId = tileIdBySlot.get(frameSlot)
        return tileId === undefined ? [] : [{ tileId, tileIndex: tileOfSlot(frameSlot, tileset.columns), x: 0, y: 0 }]
      }),
      animationFrameDuration: frameDuration,
      animationLoop: true,
    },
  ]))
}

/** Adds tiles that form a block, row by row. They take the first place where the whole block fits, which can be below the others. */
export function applyBlockToLayout<T extends { tileRefs: TileRef[]; metadata: Record<string, unknown> }>(target: T, tileIds: number[], columns: number) {
  const rows = tileIds.length / columns
  const isKnown = tileIds.some((tileId) => target.tileRefs.some((ref) => ref.tileId === tileId))
  if (tileIds.length < 2 || !Number.isInteger(rows) || isKnown) return applyTilesToLayout(target, tileIds)

  const width = Math.max(columns, Number(target.metadata.width ?? 1))
  const height = Math.max(1, Number(target.metadata.height ?? 1))
  const occupied = buildOccupiedSet(target.tileRefs, width, height)
  const cells = (left: number, top: number) => tileIds.map((tileId, index) => ({ tileId, x: left + (index % columns), y: top + Math.floor(index / columns) }))
  for (let top = 0; ; top += 1) {
    for (let left = 0; left + columns <= width; left += 1) {
      const block = cells(left, top)
      if (block.some(({ x, y }) => occupied.has(cellKey(x, y)))) continue
      return { ...target, tileRefs: [...target.tileRefs, ...block], metadata: { ...target.metadata, width, height: Math.max(height, top + rows) } }
    }
  }
}

export function applyTilesToLayout<T extends { tileRefs: TileRef[]; metadata: Record<string, unknown> }>(target: T, tileIds: number[]) {
  const existingIds = new Set(target.tileRefs.map((ref) => ref.tileId))
  const nextTileRefs = [...target.tileRefs]
  const nextCount = placedRefs(target.tileRefs).length + tileIds.filter((tileId) => !existingIds.has(tileId)).length
  const currentWidth = Math.max(1, Number(target.metadata.width ?? 1))
  let width = currentWidth
  let height = Math.max(1, Number(target.metadata.height ?? 1))

  if (width * height < nextCount) {
    width = Math.max(width, Math.ceil(Math.sqrt(nextCount)))
    height = Math.max(height, Math.ceil(nextCount / width))
  }

  let occupied = buildOccupiedSet(nextTileRefs, width, height)
  for (const tileId of tileIds) {
    if (existingIds.has(tileId)) continue
    const slot = findNextEmptySlot(occupied, width, height)
    if (!slot) {
      height += 1
      occupied = buildOccupiedSet(nextTileRefs, width, height)
    }
    const nextSlot = slot ?? findNextEmptySlot(occupied, width, height)
    if (!nextSlot) continue
    nextTileRefs.push({ tileId, x: nextSlot.x, y: nextSlot.y })
    occupied.add(cellKey(nextSlot.x, nextSlot.y))
    existingIds.add(tileId)
  }

  return {
    ...target,
    tileRefs: nextTileRefs,
    metadata: { ...target.metadata, width, height },
  }
}

/** Moves a tile to a cell. A tile that is there already changes places with it. */
export function moveLayoutItem<T extends { tileRefs: TileRef[] }>(target: T, source: { tileId: number | null; x: number; y: number }, destination: { tileId: number | null; x: number; y: number }) {
  const sourceRef = target.tileRefs.find((ref) => ref.tileId === source.tileId)
  const destinationRef = target.tileRefs.find((ref) => ref.tileId === destination.tileId)
  if (source.tileId != null && !sourceRef) return target
  if (destination.tileId != null && !destinationRef) return target
  if (!sourceRef?.unplaced && source.x === destination.x && source.y === destination.y) return target
  return {
    ...target,
    tileRefs: target.tileRefs.map((ref) => {
      if (ref === sourceRef) return { tileId: ref.tileId, x: destination.x, y: destination.y }
      // The other tile gets the free cell, or takes the place among the unplaced tiles.
      if (ref === destinationRef) return sourceRef?.unplaced ? { ...ref, unplaced: true } : { ...ref, x: source.x, y: source.y }
      return ref
    }),
  }
}

function cellKey(x: number, y: number) {
  return `${x}:${y}`
}

function buildOccupiedSet(tileRefs: TileRef[], width: number, height: number) {
  return new Set(
    placedRefs(tileRefs)
      .filter((ref) => ref.x >= 0 && ref.x < width && ref.y >= 0 && ref.y < height)
      .map((ref) => cellKey(ref.x, ref.y)),
  )
}

function findNextEmptySlot(occupied: Set<string>, width: number, height: number) {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!occupied.has(cellKey(x, y))) return { x, y }
    }
  }
  return null
}
