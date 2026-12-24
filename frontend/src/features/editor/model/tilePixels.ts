import type { ComposedTileMetadata, Tileset } from './types'

export type PixelSettings = Pick<ComposedTileMetadata, 'blockedColors' | 'deletedPixels'>
type Rect = { x: number; y: number; width: number; height: number }

/** The blocked colors and deleted pixels of a slot. The image of the tileset still contains these pixels. */
export function pixelSettingsOf(tileset: Tileset, col: number, row: number): PixelSettings | undefined {
  const slot = tileset.tileMap?.[`${col},${row}`]
  return slot?.blockedColors?.length || slot?.deletedPixels?.length ? slot : undefined
}

/** Position of a tile on the image of a composed tileset, with its pixel settings. */
export function tileSection(tileset: Tileset, col: number, row: number) {
  return { col, row, tileWidth: tileset.tileWidth, tileHeight: tileset.tileHeight, pixels: pixelSettingsOf(tileset, col, row) }
}

/** Draws a tile in its original size on a canvas of the same size, without its blocked colors and deleted pixels. */
export function drawFilteredTile(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  { x: sourceX, y: sourceY, width, height }: Rect,
  { blockedColors = [], deletedPixels = [] }: PixelSettings = {},
) {
  ctx.clearRect(0, 0, width, height)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(image, sourceX, sourceY, width, height, 0, 0, width, height)
  if (blockedColors.length === 0 && deletedPixels.length === 0) return

  const imageData = ctx.getImageData(0, 0, width, height)
  const blocked = new Set(blockedColors.map((color) => normalizeColorHex(color)).filter((color): color is string => Boolean(color)))
  const deleted = new Set(deletedPixels)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      const color = rgbToHex(imageData.data[offset], imageData.data[offset + 1], imageData.data[offset + 2])
      if (deleted.has(`${x},${y}`) || blocked.has(color)) {
        imageData.data[offset + 3] = 0
      }
    }
  }
  ctx.putImageData(imageData, 0, 0)
}

type FilteredTile = Rect & { image: HTMLImageElement; canvas: HTMLCanvasElement }

// A map shows the same tile in many cells.
const filteredTiles = new WeakMap<PixelSettings, FilteredTile>()

/** Draws a tile scaled into the target. */
export function drawTile(ctx: CanvasRenderingContext2D, image: HTMLImageElement, source: Rect, target: Rect, pixels?: PixelSettings) {
  const { x, y, width, height } = source
  if (!pixels) {
    ctx.drawImage(image, x, y, width, height, target.x, target.y, target.width, target.height)
    return
  }
  let tile = filteredTiles.get(pixels)
  if (!tile || tile.image !== image || tile.x !== x || tile.y !== y || tile.width !== width || tile.height !== height) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const tileCtx = canvas.getContext('2d')
    if (!tileCtx) return
    drawFilteredTile(tileCtx, image, source, pixels)
    tile = { ...source, image, canvas }
    filteredTiles.set(pixels, tile)
  }
  ctx.drawImage(tile.canvas, 0, 0, width, height, target.x, target.y, target.width, target.height)
}

export function normalizeColorHex(color: string) {
  const value = color.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(value)) return value
  if (/^[0-9a-f]{6}$/.test(value)) return `#${value}`
  return null
}

export function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`
}
