import type { Item } from '../../model/equipment'
import type { SlotIndex } from './controls'
import type { MenuDirection, MenuPageControls } from './PauseMenu'
import { assignItem } from './equipmentSlots'
import type { PlayerState } from './PlayerState'
import type { ItemIcons } from './types'

export type ItemEntry = { id: string; name: string; icon: HTMLCanvasElement | null }

/** The owned items in the menu, with the selected one. It does not draw anything. */
export class ItemMenu implements MenuPageControls {
  private readonly state: PlayerState
  private readonly items: Item[]
  private readonly icons: ItemIcons
  private selectedId: string | null = null

  constructor(state: PlayerState, items: Item[] = [], icons: ItemIcons = new Map()) {
    this.state = state
    this.items = items
    this.icons = icons
  }

  get entries(): ItemEntry[] {
    return [...this.state.inventory.ownedItems].map((id) => this.entry(id))
  }

  /** The first item is selected if the selected one is used up. */
  get selectedIndex(): number {
    return Math.max(0, this.entries.findIndex(({ id }) => id === this.selectedId))
  }

  /** A picked up item that the project does not define has only an ID. */
  entry(id: string): ItemEntry {
    return { id, name: this.items.find((item) => item.id === id)?.name ?? id, icon: this.icons.get(id) ?? null }
  }

  get slots(): Array<ItemEntry | null> {
    return this.state.inventory.equipment.map((id) => (id === null ? null : this.entry(id)))
  }

  move(direction: MenuDirection): void {
    if (direction !== 'left' && direction !== 'right') return
    const step = direction === 'left' ? -1 : 1
    const { entries } = this
    if (entries.length > 0) this.selectedId = entries[(this.selectedIndex + step + entries.length) % entries.length].id
  }

  assign(slot: SlotIndex): void {
    const selected = this.entries[this.selectedIndex]
    if (selected) assignItem(this.state.inventory, slot, selected.id)
  }
}
