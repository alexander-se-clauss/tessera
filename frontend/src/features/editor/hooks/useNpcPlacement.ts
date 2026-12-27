import type { Dispatch, SetStateAction } from 'react'
import { setSelectedNpcId } from '../model/editorSlice'
import { npcList } from '../model/npcs'
import type { GameMap, PlacedNpc, Tileset } from '../model/types'
import { usePlacements } from './usePlacements'

type UseNpcPlacementParams = {
  draftMap: GameMap | null
  setDraftMap: Dispatch<SetStateAction<GameMap | null>>
  sprites: Tileset[]
}

/** Places, selects, moves and changes the NPCs of the draft. The brush places the chosen sprite. */
export function useNpcPlacement({ draftMap, setDraftMap, sprites }: UseNpcPlacementParams) {
  return usePlacements<PlacedNpc, number>({
    draftMap, setDraftMap, list: npcList, setSelectedId: setSelectedNpcId,
    create: (spriteId, cell) => (sprites.some(({ id }) => id === spriteId) ? { id: crypto.randomUUID(), spriteId, ...cell, facing: 'down' } : null),
  })
}
