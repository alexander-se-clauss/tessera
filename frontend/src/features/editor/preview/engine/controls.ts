/** The slots for items that the player can use, from left to right. */
export type SlotIndex = 0 | 1

/** All keys of the game, as `KeyboardEvent.key` in lower case. The texts in the menu come from here, too. */
export const CONTROLS = {
  move: { up: 'w', left: 'a', down: 's', right: 'd' },
  interact: 'k',
  menu: 'backspace',
  /** Use the item in the slot. */
  useSlot: ['j', 'l'],
  /** Only while the menu is open: put the selected item into the slot. */
  assignSlot: ['1', '2'],
  /** Only while the menu is open. The keys of `move` work there, too. */
  menuMove: { up: 'arrowup', left: 'arrowleft', down: 'arrowdown', right: 'arrowright' },
  menuPage: { previous: 'q', next: 'e' },
  confirm: 'enter',
} as const

export const SLOTS: readonly SlotIndex[] = [0, 1]
