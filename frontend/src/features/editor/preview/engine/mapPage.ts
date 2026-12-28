import { fitLayout, type MapOverview } from './mapOverview'
import { drawBox, MENU_BODY } from './menuShapes'
import { drawPixelArt, fill, type PixelArt } from './pixelArt'
import { drawText, shortenText, textWidth } from './pixelText'

const RIGHT = MENU_BODY.x + MENU_BODY.width
const PLACE_Y = MENU_BODY.y + 9
const NAME_Y = MENU_BODY.y + MENU_BODY.height - 7
/** The space for the layout, without the arrows around it. */
const LAYOUT = { x: MENU_BODY.x + 5, y: MENU_BODY.y + 23, width: MENU_BODY.width - 11, height: 45 }

export const DUNGEON_MAP_ART: PixelArt = [
  'ooooooooo',
  'owwaowwao',
  'owrwowwwo',
  'owwrrwrwo',
  'owwwowrwo',
  'oawwoawwo',
  'ooooooooo',
]

export const COMPASS_ART: PixelArt = [
  '..ooooo..',
  '.oywwryo.',
  'oywwrrwyo',
  'owwrowbwo',
  'oywbbwwyo',
  '.oybwwyo.',
  '..ooooo..',
]

const ARROWS = {
  left: ['..o', '.oo', 'ooo', '.oo', '..o'],
  right: ['o..', 'oo.', 'ooo', 'oo.', 'o..'],
  up: ['..o..', '.ooo.', 'ooooo'],
  down: ['ooooo', '.ooo.', '..o..'],
} satisfies Record<string, PixelArt>

export function drawMapPage(ctx: CanvasRenderingContext2D, overview: MapOverview): void {
  const { heading, kind, place, notice, cells, dungeonItems } = overview
  const kindWidth = kind ? textWidth(ctx, kind) + 6 : 0
  drawText(ctx, shortenText(ctx, heading, MENU_BODY.width - kindWidth), MENU_BODY.x, MENU_BODY.y)
  if (kind) drawText(ctx, kind, RIGHT, MENU_BODY.y, 'red', 'right')
  const label = 'You are in:'
  const placeX = MENU_BODY.x + textWidth(ctx, label) + 4
  drawText(ctx, label, MENU_BODY.x, PLACE_Y)
  drawText(ctx, shortenText(ctx, place, RIGHT - placeX), placeX, PLACE_Y)

  if (cells.length > 0) drawLayout(ctx, overview)
  // Without a layout, the reason takes its place.
  if (notice && cells.length === 0) drawText(ctx, notice, MENU_BODY.x + MENU_BODY.width / 2, LAYOUT.y + 20, 'ink', 'center')
  else if (notice) drawText(ctx, notice, RIGHT, NAME_Y, 'ink', 'right')

  if (dungeonItems) {
    drawOwned(ctx, 'Map', DUNGEON_MAP_ART, dungeonItems.map, MENU_BODY.x)
    drawOwned(ctx, 'Compass', COMPASS_ART, dungeonItems.compass, MENU_BODY.x + 34)
  }
}

function drawOwned(ctx: CanvasRenderingContext2D, name: string, art: PixelArt, isOwned: boolean, x: number): void {
  if (isOwned) drawPixelArt(ctx, art, x, NAME_Y - 1)
  drawText(ctx, isOwned ? name : `No ${name}`, isOwned ? x + 12 : x, NAME_Y)
}

function drawLayout(ctx: CanvasRenderingContext2D, { cells, current }: MapOverview): void {
  const view = fitLayout(cells, current, LAYOUT.width, LAYOUT.height)
  const { cellWidth, cellHeight, minCol, minRow, cols, rows, cut } = view
  const width = cols * cellWidth + 1
  const height = rows * cellHeight + 1
  const left = LAYOUT.x + Math.floor((LAYOUT.width + 1 - width) / 2)
  const top = LAYOUT.y + Math.floor((LAYOUT.height + 1 - height) / 2)

  for (const { col, row } of cells) {
    if (col < minCol || col >= minCol + cols || row < minRow || row >= minRow + rows) continue
    const x = left + (col - minCol) * cellWidth
    const y = top + (row - minRow) * cellHeight
    const isCurrent = current?.col === col && current.row === row
    // Neighbors share their outline.
    drawBox(ctx, x, y, cellWidth + 1, cellHeight + 1, isCurrent ? 'red' : 'light')
    if (!isCurrent) continue
    // A light middle, so that the marker does not depend on the color alone.
    const insetX = Math.round((cellWidth + 1) / 3)
    const insetY = Math.round((cellHeight + 1) / 3)
    fill(ctx, 'light', x + insetX, y + insetY, cellWidth + 1 - 2 * insetX, cellHeight + 1 - 2 * insetY)
  }

  const middleX = left + Math.floor(width / 2)
  const middleY = top + Math.floor(height / 2)
  if (cut.left) drawPixelArt(ctx, ARROWS.left, left - 5, middleY - 2)
  if (cut.right) drawPixelArt(ctx, ARROWS.right, left + width + 2, middleY - 2)
  if (cut.up) drawPixelArt(ctx, ARROWS.up, middleX - 2, top - 5)
  if (cut.down) drawPixelArt(ctx, ARROWS.down, middleX - 2, top + height + 2)
}
