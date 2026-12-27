import type { ListState } from '../hooks/useEditorSession'
import type { PlacedNpc } from '../model/types'
import type { NpcLook } from './npcLooks'

/** Everything that the tab "NPCs" shows and changes, for the palette, the map and the inspector. */
export type NpcEditing = {
  /** Of the sprites. */
  listState: ListState
  looks: ReadonlyMap<number, NpcLook>
  /** The sprite that the brush places. */
  chosenSpriteId: number | null
  selectedNpc: PlacedNpc | null
  onChoose: (spriteId: number) => void
  onUpdate: (npcId: string, changes: Partial<Omit<PlacedNpc, 'id'>>) => void
  /** Whether the events of the map are known. */
  areEventsLoaded: boolean
  /** Places an empty message on the cell of the NPC. Returns its ID, or null if it could not be created. */
  onCreateMessage: (npc: PlacedNpc) => Promise<number | null>
  onImportSprite: () => void
  onRetryLoad: () => void
}
