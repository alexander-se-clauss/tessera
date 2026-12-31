import { makeFrame, makeState } from '../../../../__tests__/harness/spriteDialog'
import { NO_DROPS } from '../../../../model/drops'
import type { Equipment } from '../../../../model/equipment'
import type { SpriteDefinition } from '../../../../model/sprite'
import type { SpriteAction } from '../../../../model/spriteActions'
import type { EnemyMovement, PlacedEnemy } from '../../../../model/types'
import type { EnemyKind } from '../../EnemyEntity'
import { TILE } from './createEngine'

export const sprite: SpriteDefinition = {
  id: '5', projectId: '1', name: 'Slime', imageUrl: '', blockedColors: [], actions: [], baseFrameWidth: TILE, baseFrameHeight: TILE,
  columns: 1, rows: 1, createdAt: '', updatedAt: '', states: [makeState('walk_down', [makeFrame(0, 0)])],
}
/** An enemy type as large as a cell. It does not hurt and has one hit point. */
export const kind = (movement: EnemyMovement, changes: Partial<EnemyKind> = {}): EnemyKind => ({
  sprite, image: { name: 'slime' } as unknown as HTMLCanvasElement, collisionBox: { offsetX: 0, offsetY: 0, width: TILE, height: TILE }, moveSpeed: 2, movement,
  touchDamage: 0, hitPoints: 1, immuneTags: [], senses: null, attacks: [], sounds: {}, drops: NO_DROPS, ...changes,
})

export const enemy = (enemyTypeId: string, x: number, y: number, facing: PlacedEnemy['facing'] = 'right'): PlacedEnemy => ({ id: `${enemyTypeId}-${x}-${y}`, enemyTypeId, x, y, facing, returns: 'on_room_exit' })

const SWING: SpriteAction = { id: 'swing', name: 'Swing', sequences: { right: { steps: [{ id: 'r1', duration: 100, body: null, held: null }] } } }
const EQUIPMENT: Equipment = {
  revision: 1, items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: 'slash' }],
  actionSets: [{ id: 'slash', name: 'Slash', behavior: { type: 'directional_contact', contactTag: 'blade', damage: 1, contactAreas: { r1: { x: TILE, y: 0, width: 2 * TILE, height: TILE } } } }],
}
/** Engine options for a player with a sword that reaches the two cells to the right. The key is "j". */
export const SWORD = {
  equipment: EQUIPMENT, actions: [SWING],
  player: { loadout: { actionBindings: [{ actionSetId: 'slash', spriteActionId: 'swing' }], ownedItemIds: ['sword'], startingSlots: ['sword', null] as [string, null] } },
}
