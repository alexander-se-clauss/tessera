import type { MenuDirection, MenuPageControls, MenuSound } from './PauseMenu'
import type { PixelArt } from './pixelArt'
import { bootsArt, tunicArt } from './wearableArt'

export type Wearable = { name: string; art: PixelArt; isLocked?: boolean }
export type WearableRow = { title: string; options: readonly Wearable[] }

/** Examples until the game has wearables of its own. They have no effect. */
const DEMO_WEARABLES: readonly WearableRow[] = [
  {
    title: 'Tunic',
    options: [
      { name: 'Green tunic', art: tunicArt('g', 'l') },
      { name: 'Blue tunic', art: tunicArt('b', 'w') },
      { name: 'Red tunic', art: tunicArt('r', 'y'), isLocked: true },
    ],
  },
  {
    title: 'Boots',
    options: [
      { name: 'Leather boots', art: bootsArt('a', 'y') },
      { name: 'Winter boots', art: bootsArt('b', 'w') },
      { name: 'Iron boots', art: bootsArt('s', 'w'), isLocked: true },
    ],
  },
]

/** What the player wears: exactly one option per row. Kept until the preview closes. It does not draw anything. */
export class WearablesMenu implements MenuPageControls {
  readonly rows = DEMO_WEARABLES
  /** The index of the worn option of each row. */
  readonly worn: number[] = DEMO_WEARABLES.map(() => 0)
  readonly cursor = { row: 0, column: 0 }

  get selected(): Wearable {
    return this.rows[this.cursor.row].options[this.cursor.column]
  }

  /** To the sides, the cursor goes around the end of its row. */
  move(direction: MenuDirection): MenuSound | null {
    const { cursor, rows } = this
    const before = { ...cursor }
    if (direction === 'up') cursor.row = Math.max(0, cursor.row - 1)
    if (direction === 'down') cursor.row = Math.min(rows.length - 1, cursor.row + 1)
    const { length } = rows[cursor.row].options
    if (direction === 'left') cursor.column = (cursor.column - 1 + length) % length
    if (direction === 'right') cursor.column = (cursor.column + 1) % length
    cursor.column = Math.min(cursor.column, length - 1)
    return cursor.row === before.row && cursor.column === before.column ? null : 'menuMove'
  }

  confirm(): MenuSound | null {
    const { row, column } = this.cursor
    if (this.selected.isLocked) return 'unavailable'
    if (this.worn[row] === column) return null
    this.worn[row] = column
    return 'equip'
  }
}
