import { makeFrame, makeState } from '../../../../__tests__/harness/spriteDialog'
import type { SpriteDefinition } from '../../../../model/sprite'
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
  touchDamage: 0, hitPoints: 1, immuneTags: [], returns: 'on_room_exit', senses: null, attacks: [], ...changes,
})

export const enemy = (enemyTypeId: string, x: number, y: number, facing: PlacedEnemy['facing'] = 'right'): PlacedEnemy => ({ id: `${enemyTypeId}-${x}-${y}`, enemyTypeId, x, y, facing })
