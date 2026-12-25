import { useMemo } from 'react'
import { emptyLoadout } from '../model/equipment'
import { isBroken, itemProblem } from '../model/itemLinks'
import { tilesetToSpriteDefinition } from '../model/sprite'
import type { PlayerConfig, Project, Tileset } from '../model/types'

/** Whether a saved item lost its animation, its art or a contact area, for example after a change of the sprite. */
export function useHasBrokenItems(project: Project | null, playerConfig: PlayerConfig | null, sprites: Tileset[]): boolean {
  return useMemo(() => {
    const playerSprite = sprites.find(({ id }) => id === playerConfig?.spriteId)
    const equipment = project?.equipment
    if (!playerSprite || !equipment || equipment.items.length === 0) return false
    const { actions } = tilesetToSpriteDefinition(playerSprite)
    const links = { equipment, loadout: playerConfig?.loadout ?? emptyLoadout }
    const spriteIds = new Set(sprites.map(({ id }) => id))
    return equipment.items.some((item) => isBroken(itemProblem(item, links, actions, spriteIds)))
  }, [playerConfig, project, sprites])
}
