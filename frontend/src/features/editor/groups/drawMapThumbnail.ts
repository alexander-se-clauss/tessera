import { drawTile } from '../model/tilePixels'
import { tileRenderSource, type TileRenderSource } from '../model/tileRenderSource'
import type { MapLayer, Tileset } from '../model/types'

const EMPTY_COLOR = '#1a1a2e'

// Shared across all thumbnails
const imageCache = new Map<string, HTMLImageElement>()

function loadImage(url: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(url)
  if (cached) return Promise.resolve(cached)
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => { imageCache.set(url, img); resolve(img) }
    img.onerror = () => resolve(img)
    img.src = url
  })
}

/**
 * Draws the background layer on the whole canvas, with `scale` pixels per tile and the same images as the map editor.
 * The canvas is empty until all images are loaded. Images that cannot be loaded are skipped.
 * Abort the signal when the drawing is outdated: images that arrive later are then ignored.
 */
export async function drawMapThumbnail(canvas: HTMLCanvasElement, layers: MapLayer[], tilesets: Tileset[], scale: number, signal?: AbortSignal) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  // Read before loading: the canvas can have another size afterwards.
  const { width, height } = canvas

  const clear = () => {
    ctx.imageSmoothingEnabled = false
    ctx.fillStyle = EMPTY_COLOR
    ctx.fillRect(0, 0, width, height)
  }
  clear()

  const tiles = (layers.find((layer) => layer.type === 'background')?.tiles ?? []).flatMap((tile) => {
    const source = tileRenderSource(tilesets, tile.tilesetId, tile.tileIndex)
    return source?.imageUrl ? [{ tile, source }] : []
  })
  if (tiles.length === 0) return

  const urls = [...new Set(tiles.map(({ source }) => source.imageUrl))]
  const images = new Map(await Promise.all(urls.map(async (url) => [url, await loadImage(url)] as const)))
  if (signal?.aborted) return

  clear()
  // A tile ends where the next one starts. Otherwise rounding would leave gaps between tiles.
  const spanOf = (position: number) => {
    const start = Math.round(position * scale)
    return { start, size: Math.max(1, Math.round((position + 1) * scale) - start) }
  }
  for (const { tile, source } of tiles) {
    const image = images.get(source.imageUrl)
    if (!image || !image.complete || image.naturalWidth === 0) continue
    const section = sectionOf(source, image)
    if (!section) continue
    const [x, y] = [spanOf(tile.x), spanOf(tile.y)]
    drawTile(ctx, image, section, { x: x.start, y: y.start, width: x.size, height: y.size }, source.pixels)
  }
}

/** The section of the image that shows the tile, or null if the tileset does not define it. */
function sectionOf({ tileIndex, columns, tileWidth, tileHeight }: TileRenderSource, image: HTMLImageElement) {
  // The image shows only this tile.
  if (tileIndex == null) return { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight }
  if (!columns || !tileWidth || !tileHeight) return null
  return { x: (tileIndex % columns) * tileWidth, y: Math.floor(tileIndex / columns) * tileHeight, width: tileWidth, height: tileHeight }
}
