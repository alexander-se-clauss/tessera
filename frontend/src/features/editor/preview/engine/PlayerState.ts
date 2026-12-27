export interface Inventory {
  rupees: number
  smallKeys: Record<number, number>
  bossKeys: Record<number, boolean>
  /** Dungeon maps and compasses by map group. */
  dungeonMaps: Record<number, boolean>
  compasses: Record<number, boolean>
  /** IDs of the owned items that can be equipped. They are valid in all map groups. */
  ownedItems: Set<string>
  /** The owned items in the two slots. */
  equipment: [string | null, string | null]
  /** How many the player has of each custom item, by its ID. They are valid in all map groups, like equipment. */
  customItems: Map<string, number>
}

export const MAX_RUPEES = 9999
/** 20 hearts. The HUD has no space for more. */
export const MAX_HALF_HEARTS = 40

export interface Health {
  currentHalfHearts: number
  maxHalfHearts: number
}

export class PlayerState {
  inventory: Inventory = {
    rupees: 0,
    smallKeys: {},
    bossKeys: {},
    dungeonMaps: {},
    compasses: {},
    ownedItems: new Set(),
    equipment: [null, null],
    customItems: new Map(),
  }

  health: Health = {
    currentHalfHearts: 6,
    maxHalfHearts: 6,
  }

  addRupees(amount: number): void {
    this.inventory.rupees = Math.min(MAX_RUPEES, this.inventory.rupees + amount)
  }

  addSmallKey(mapGroupId: number, amount = 1): void {
    this.inventory.smallKeys[mapGroupId] = (this.inventory.smallKeys[mapGroupId] ?? 0) + amount
  }

  useSmallKey(mapGroupId: number): boolean {
    const count = this.inventory.smallKeys[mapGroupId] ?? 0
    if (count <= 0) return false
    this.inventory.smallKeys[mapGroupId] = count - 1
    return true
  }

  takeDamage(halfHearts: number): void {
    this.health.currentHalfHearts = Math.max(0, this.health.currentHalfHearts - halfHearts)
  }

  heal(halfHearts: number): void {
    this.health.currentHalfHearts = Math.min(this.health.maxHalfHearts, this.health.currentHalfHearts + halfHearts)
  }

  isDead(): boolean {
    return this.health.currentHalfHearts <= 0
  }
}
