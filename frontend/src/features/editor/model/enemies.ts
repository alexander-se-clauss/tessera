import { cellKey, indexTiles, solidObjectCells } from './mapCells'
import { cellSolidity } from './solidity'
import type { CollisionBox, EnemyConfig, EnemyType, EnemyTypeRequest, GameMap, ObjectType, PlacedEnemy, SelectedArea, SelectedCell, Tileset } from './types'
import { normalizeSelectedArea } from './utils'

/** The settings of a new enemy type. */
export const NEW_ENEMY_CONFIG: EnemyTypeRequest['config'] = {
  moveSpeed: 2,
  collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 },
  movement: { type: 'wander', radius: 3 },
  touchDamage: 1,
  hitPoints: 1,
  immuneTags: [],
  returns: 'on_room_exit',
  senses: null,
  attacks: [],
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
    returns: config?.returns ?? NEW_ENEMY_CONFIG.returns,
    senses: config?.senses ?? null,
    attacks: config?.attacks ?? [],
  }
}

// ── Changes of the map. All return the same map if nothing changes, so that it is not saved. ──

const isInMap = ({ width, height }: GameMap, { x, y }: SelectedCell) => x >= 0 && y >= 0 && x < width && y < height

export function findEnemyAt(enemies: PlacedEnemy[], { x, y }: SelectedCell): PlacedEnemy | null {
  return enemies.find((enemy) => enemy.x === x && enemy.y === y) ?? null
}

/** Adds the enemy and replaces the one in the same cell. */
export function placeEnemy(map: GameMap, enemy: PlacedEnemy): GameMap {
  if (!isInMap(map, enemy)) return map
  return { ...map, enemies: [...map.enemies.filter(({ x, y }) => x !== enemy.x || y !== enemy.y), enemy] }
}

/** Does nothing if another enemy is in the cell, so that none is lost while one is dragged across it. */
export function moveEnemy(map: GameMap, enemyId: string, { x, y }: SelectedCell): GameMap {
  if (!isInMap(map, { x, y }) || findEnemyAt(map.enemies, { x, y })) return map
  return changeEnemy(map, enemyId, { x, y })
}

/** Use `moveEnemy` for the position. */
export function changeEnemy(map: GameMap, enemyId: string, changes: Partial<Omit<PlacedEnemy, 'id'>>): GameMap {
  if (!map.enemies.some(({ id }) => id === enemyId)) return map
  return { ...map, enemies: map.enemies.map((enemy) => (enemy.id === enemyId ? { ...enemy, ...changes } : enemy)) }
}

export function eraseEnemiesInArea(map: GameMap, area: SelectedArea): GameMap {
  const { minX, minY, maxX, maxY } = normalizeSelectedArea(area)
  const enemies = map.enemies.filter(({ x, y }) => x < minX || x > maxX || y < minY || y > maxY)
  return enemies.length === map.enemies.length ? map : { ...map, enemies }
}

// ── Where an enemy cannot stand ──

export type EnemyObstacle = 'solid' | 'border'

/** The enemies whose collision box overlaps something solid or leaves the map. Uses the same rules as the Collision tab. */
export function findBlockedEnemies(map: GameMap, enemyTypes: EnemyType[], objectTypes: ObjectType[], tilesets: Tileset[]): Map<string, EnemyObstacle> {
  const blocked = new Map<string, EnemyObstacle>()
  if (map.enemies.length === 0) return blocked
  const tiles = indexTiles(map.layers)
  const solidObjects = solidObjectCells(map.objects, objectTypes, tilesets)

  const isSolidAt = (column: number, row: number, box: { left: number; top: number; right: number; bottom: number }) => {
    const key = cellKey(column, row)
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
