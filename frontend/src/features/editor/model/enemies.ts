import { NO_DROPS } from './drops'
import { cellKey, indexTiles, solidObjectCells } from './mapCells'
import { addPlacement, changePlacement, erasePlacementsInArea, findPlacementAt, movePlacement, type PlacementList } from './placements'
import { cellSolidity } from './solidity'
import type { CollisionBox, EnemyConfig, EnemyType, EnemyTypeRequest, GameMap, ObjectType, PlacedEnemy, SelectedArea, SelectedCell, Tileset } from './types'

/** The settings of a new enemy type. */
export const NEW_ENEMY_CONFIG: EnemyTypeRequest['config'] = {
  moveSpeed: 2,
  collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 },
  movement: { type: 'wander', radius: 3 },
  touchDamage: 1,
  hitPoints: 1,
  immuneTags: [],
  senses: null,
  attacks: [],
  sounds: {},
  drops: NO_DROPS,
}

/** Fills in what an enemy type does not have because it was stored earlier. Such an enemy stands and does not hurt, as before. */
export function completeEnemyConfig(config?: EnemyConfig): EnemyTypeRequest['config'] {
  return {
    moveSpeed: config?.moveSpeed ?? NEW_ENEMY_CONFIG.moveSpeed,
    collisionBox: config?.collisionBox ?? NEW_ENEMY_CONFIG.collisionBox,
    movement: config?.movement ?? { type: 'stand' },
    touchDamage: config?.touchDamage ?? 0,
    hitPoints: config?.hitPoints ?? NEW_ENEMY_CONFIG.hitPoints,
    immuneTags: config?.immuneTags ?? NEW_ENEMY_CONFIG.immuneTags,
    senses: config?.senses ?? null,
    attacks: config?.attacks ?? [],
    sounds: config?.sounds ?? {},
    drops: config?.drops ?? NO_DROPS,
  }
}

// ── Changes of the map, see `placements.ts` ──

export const enemyList: PlacementList<PlacedEnemy> = {
  of: (map) => map.enemies,
  replaceIn: (map, enemies) => ({ ...map, enemies }),
}

export const findEnemyAt = (enemies: PlacedEnemy[], cell: SelectedCell) => findPlacementAt(enemies, cell)
export const placeEnemy = (map: GameMap, enemy: PlacedEnemy) => addPlacement(enemyList, map, enemy)
export const moveEnemy = (map: GameMap, enemyId: string, cell: SelectedCell) => movePlacement(enemyList, map, enemyId, cell)
export const changeEnemy = (map: GameMap, enemyId: string, changes: Partial<Omit<PlacedEnemy, 'id'>>) => changePlacement(enemyList, map, enemyId, changes)
export const eraseEnemiesInArea = (map: GameMap, area: SelectedArea) => erasePlacementsInArea(enemyList, map, area)

// ── Where an enemy cannot stand ──

export type EnemyObstacle = 'solid' | 'border'

/** The enemies whose collision box overlaps something solid or an NPC, or leaves the map. For what is solid, it uses the rules of the Collision tab. */
export function findBlockedEnemies(map: GameMap, enemyTypes: EnemyType[], objectTypes: ObjectType[], tilesets: Tileset[]): Map<string, EnemyObstacle> {
  const blocked = new Map<string, EnemyObstacle>()
  if (map.enemies.length === 0) return blocked
  const tiles = indexTiles(map.layers)
  const solidObjects = solidObjectCells(map.objects, objectTypes, tilesets)
  const npcCells = new Set(map.npcs.map(({ x, y }) => cellKey(x, y)))

  const isSolidAt = (column: number, row: number, box: { left: number; top: number; right: number; bottom: number }) => {
    const key = cellKey(column, row)
    if (npcCells.has(key)) return true
    const display = { background: tiles.background?.get(key) ?? null, foreground: tiles.foreground?.get(key) ?? null, collision: tiles.collision?.get(key) ?? null }
    const solid = cellSolidity(display, solidObjects.has(key), tilesets)
    if (!solid) return false
    const hitbox = solid.tile?.metadata?.hitbox
    if (!hitbox) return true
    const left = column * map.tileWidth + hitbox.offsetX
    const top = row * map.tileHeight + hitbox.offsetY
    return box.left < left + hitbox.width && box.right > left && box.top < top + hitbox.height && box.bottom > top
  }

  for (const enemy of map.enemies) {
    const { width, height }: CollisionBox = completeEnemyConfig(enemyTypes.find(({ id }) => id === enemy.enemyTypeId)?.config).collisionBox
    const box = { left: enemy.x * map.tileWidth, top: enemy.y * map.tileHeight, right: enemy.x * map.tileWidth + width, bottom: enemy.y * map.tileHeight + height }
    if (box.right > map.width * map.tileWidth || box.bottom > map.height * map.tileHeight) {
      blocked.set(enemy.id, 'border')
      continue
    }
    for (let row = enemy.y; row * map.tileHeight < box.bottom; row += 1) {
      for (let column = enemy.x; column * map.tileWidth < box.right; column += 1) {
        if (isSolidAt(column, row, box)) blocked.set(enemy.id, 'solid')
      }
    }
  }
  return blocked
}
