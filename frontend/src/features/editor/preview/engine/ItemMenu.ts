import type { Item } from '../../model/equipment'
import type { SlotIndex } from './controls'
import { DEMO_ITEMS } from './demoItems'
import { assignItem, type ItemHoldings } from './equipmentSlots'
import type { MenuDirection, MenuPageControls, MenuSound } from './PauseMenu'
import type { PixelArt } from './pixelArt'
import type { PlayerState } from './PlayerState'
import type { ItemIcons } from './types'

export const ITEMS_PER_ROW = 8

/** `art` replaces the icon of items that do not come from a project. */
export type ItemEntry = { id: string; name: string; icon: HTMLCanvasElement | null; art?: PixelArt }

/** Where the items in the menu come from. The slots follow the same rules for all sources. */
type ItemSource = { holdings: ItemHoldings; entry: (id: string) => ItemEntry }

/** The items in the menu, with the selected one. It does not draw anything. */
export class ItemMenu implements MenuPageControls {
  private readonly owned: ItemSource
  private readonly demo: ItemSource
  private readonly projectHasItems: boolean
  private selectedId: string | null = null

  constructor(state: PlayerState, items: Item[] = [], icons: ItemIcons = new Map()) {
    this.projectHasItems = items.length > 0
    this.owned = {
      holdings: state.inventory,
      // A picked up item that the project does not define has only an ID.
      entry: (id) => ({ id, name: items.find((item) => item.id === id)?.name ?? id, icon: icons.get(id) ?? null }),
    }
    this.demo = {
      holdings: { ownedItems: new Set(DEMO_ITEMS.map(({ id }) => id)), equipment: [null, null] },
      entry: (id) => ({ id, name: '', icon: null, ...DEMO_ITEMS.find((item) => item.id === id) }),
    }
  }

  /** Demo items are only there while there is nothing real to show. They never get into the inventory. */
  get isDemo(): boolean {
    return !this.projectHasItems && this.owned.holdings.ownedItems.size === 0
  }

  get entries(): ItemEntry[] {
    const { holdings, entry } = this.source
    return [...holdings.ownedItems].map(entry)
  }

  get slots(): Array<ItemEntry | null> {
    const { holdings, entry } = this.source
    return holdings.equipment.map((id) => (id === null ? null : entry(id)))
  }

  /** What the buttons of the slots use in the game. They cannot use demo items. */
  get usableSlots(): Array<ItemEntry | null> {
    return this.isDemo ? [null, null] : this.slots
  }

  /** The first item is selected if the selected one is used up. */
  get selectedIndex(): number {
    return Math.max(0, this.entries.findIndex(({ id }) => id === this.selectedId))
  }

  /** To the sides, the selection goes through all items and around the end. Up and down, it stays within the grid. */
  move(direction: MenuDirection): MenuSound | null {
    const { entries, selectedIndex } = this
    if (entries.length === 0) return null
    const next = nextIndex(selectedIndex, entries.length, direction)
    this.selectedId = entries[next].id
    return next === selectedIndex ? null : 'menuMove'
  }

  assign(slot: SlotIndex): MenuSound {
    const { holdings } = this.source
    const selected = this.entries[this.selectedIndex]
    if (!selected) return 'unavailable'
    assignItem(holdings, slot, selected.id)
    return holdings.equipment[slot] === null ? 'cancel' : 'equip'
  }

  private get source(): ItemSource {
    return this.isDemo ? this.demo : this.owned
  }
}

function nextIndex(index: number, count: number, direction: MenuDirection): number {
  if (direction === 'left') return (index - 1 + count) % count
  if (direction === 'right') return (index + 1) % count
  if (direction === 'up') return index < ITEMS_PER_ROW ? index : index - ITEMS_PER_ROW
  // The last row can be shorter.
  const isLastRow = Math.floor(index / ITEMS_PER_ROW) === Math.floor((count - 1) / ITEMS_PER_ROW)
  return isLastRow ? index : Math.min(index + ITEMS_PER_ROW, count - 1)
}
