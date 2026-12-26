import { CONTROLS, type SlotIndex, SLOTS } from './controls'
import type { ItemMenu } from './ItemMenu'
import { WearablesMenu } from './WearablesMenu'

export const MENU_PAGES = ['items', 'wearables', 'map'] as const
export type MenuPage = (typeof MENU_PAGES)[number]
export type MenuDirection = 'up' | 'left' | 'down' | 'right'

const DIRECTIONS: readonly MenuDirection[] = ['up', 'left', 'down', 'right']

/** What a page does with the keys. A page ignores the keys that it has no method for. */
export interface MenuPageControls {
  move?: (direction: MenuDirection) => void
  confirm?: () => void
  assign?: (slot: SlotIndex) => void
}

/** The menu while the game is paused with Backspace: which page is open, and which page gets a key. It does not draw anything. */
export class PauseMenu {
  isOpen = false
  page: MenuPage = 'items'
  readonly items: ItemMenu
  readonly wearables = new WearablesMenu()

  constructor(items: ItemMenu) {
    this.items = items
  }

  /** One key after the other. Keys before the menu opens and after it closes have no effect. */
  press(keys: string[]): void {
    for (const key of keys) {
      if (key === CONTROLS.menu) {
        this.isOpen = !this.isOpen
        if (!this.isOpen) return
        this.page = 'items'
      } else if (this.isOpen) this.pressOnPage(key)
    }
  }

  private pressOnPage(key: string): void {
    if (key === CONTROLS.menuPage.previous) return this.turn(-1)
    if (key === CONTROLS.menuPage.next) return this.turn(1)

    const { controls } = this
    if (key === CONTROLS.confirm) return controls.confirm?.()
    const direction = DIRECTIONS.find((candidate) => key === CONTROLS.move[candidate] || key === CONTROLS.menuMove[candidate])
    if (direction) return controls.move?.(direction)
    const slot = SLOTS.find((candidate) => key === CONTROLS.assignSlot[candidate])
    if (slot !== undefined) controls.assign?.(slot)
  }

  private turn(step: -1 | 1): void {
    this.page = MENU_PAGES[(MENU_PAGES.indexOf(this.page) + step + MENU_PAGES.length) % MENU_PAGES.length]
  }

  private get controls(): MenuPageControls {
    const pages: Partial<Record<MenuPage, MenuPageControls>> = { items: this.items, wearables: this.wearables }
    return pages[this.page] ?? {}
  }
}
