import type { DoorSpriteRef, DoorStates, DoorTrigger, ObjectInstanceProperties, ObjectType, Tileset } from '../../model/types'

export function defaultDoorProperties(draft: ObjectInstanceProperties, objectType: ObjectType): Partial<ObjectInstanceProperties> {
  const states = normalizeDoorStates(draft, objectType)
  const initialState = draft.initialState ?? 'closed'
  return {
    states,
    initialState,
    currentState: draft.currentState === 'open' || draft.currentState === 'closed' ? draft.currentState : initialState,
    trigger: normalizeDoorTrigger(draft.trigger),
    persistence: draft.persistence ?? 'one_shot',
  }
}

export function normalizeDoorStates(draft: ObjectInstanceProperties, objectType: ObjectType): DoorStates {
  const fallbackSprite = { tilesetId: objectType.tilesetId, tileIndex: objectType.config.visual.tileIndex }
  return {
    closed: {
      sprite: normalizeSpriteRef(draft.states?.closed.sprite, fallbackSprite),
      collision: 'solid',
    },
    // Not editable. Older doors do not have it.
    ...(draft.states?.open ? { open: draft.states.open } : {}),
  }
}

function normalizeSpriteRef(value: DoorSpriteRef | undefined, fallback: DoorSpriteRef): DoorSpriteRef {
  const tileIndex = value?.tileIndex
  return {
    tilesetId: value?.tilesetId ?? fallback.tilesetId ?? null,
    tileIndex: typeof tileIndex === 'number' && Number.isFinite(tileIndex) ? tileIndex : fallback.tileIndex,
  }
}

export function normalizeDoorTrigger(value: DoorTrigger | undefined): DoorTrigger {
  if (value?.type === 'signal') return { type: 'signal', signalId: value.signalId ?? '' }
  return {
    type: 'key',
    requiredItem: value?.type === 'key' ? value.requiredItem || 'small_key' : 'small_key',
    consume: value?.type === 'key' ? value.consume !== false : true,
  }
}

export function tileIndicesForTileset(tileset: Tileset): number[] {
  const indices = new Set<number>()
  for (const tile of tileset.tiles) indices.add(tile.index)
  for (const key of Object.keys(tileset.tileMap ?? {})) {
    const [colRaw, rowRaw] = key.split(',')
    const col = Number(colRaw)
    const row = Number(rowRaw)
    if (Number.isFinite(col) && Number.isFinite(row)) indices.add(row * tileset.columns + col)
  }
  return [...indices].sort((a, b) => a - b)
}
