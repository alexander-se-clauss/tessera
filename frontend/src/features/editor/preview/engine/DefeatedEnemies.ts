import type { EnemyReturn } from '../../model/types'

/** Which enemies do not appear, because the player defeated them. */
export class DefeatedEnemies {
  /** By map, and there by the ID of the placed enemy. */
  private readonly maps = new Map<number, Map<string, EnemyReturn>>()

  add(mapId: number, enemyId: string, returns: EnemyReturn): void {
    const enemies = this.maps.get(mapId) ?? new Map<string, EnemyReturn>()
    this.maps.set(mapId, enemies.set(enemyId, returns))
  }

  has(mapId: number, enemyId: string): boolean {
    return this.maps.get(mapId)?.has(enemyId) ?? false
  }

  /** The enemy has another setting now. Does nothing if it is not defeated. */
  changeReturn(mapId: number, enemyId: string, returns: EnemyReturn): void {
    if (this.has(mapId, enemyId)) this.add(mapId, enemyId, returns)
  }

  /** The player left the map. */
  leaveMap(mapId: number): void {
    bringBack(this.maps.get(mapId), 'on_room_exit')
  }

  /** The player respawned. This counts for all maps. */
  respawn(): void {
    for (const enemies of this.maps.values()) bringBack(enemies, 'on_respawn')
  }
}

function bringBack(enemies: Map<string, EnemyReturn> | undefined, moment: EnemyReturn) {
  for (const [id, returns] of enemies ?? []) {
    if (returns === moment) enemies?.delete(id)
  }
}
