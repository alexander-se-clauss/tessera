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

function tileImageUrl(tileset: Tileset, tileIndex: number) {
  return tileset.imageUrl || tileset.tiles.find((tile) => tile.index === tileIndex)?.imageUrl
}

/**
 * Draws the background layer on the whole canvas, with `scale` pixels per tile.
 * The canvas is empty until all images are loaded. Images that cannot be loaded are skipped.
 */
export async function drawMapThumbnail(canvas: HTMLCanvasElement, layers: MapLayer[], tilesets: Tileset[], scale: number) {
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
    const tileset = tile.tilesetId == null ? undefined : tilesets.find((candidate) => candidate.id === tile.tilesetId)
    const imageUrl = tileset && tileImageUrl(tileset, tile.tileIndex)
    return imageUrl ? [{ tile, tileset, imageUrl }] : []
  })
  if (tiles.length === 0) return

  const urls = [...new Set(tiles.map(({ imageUrl }) => imageUrl))]
  const images = new Map(await Promise.all(urls.map(async (url) => [url, await loadImage(url)] as const)))

  clear()
  const tileSize = Math.max(1, Math.round(scale))
  for (const { tile, tileset, imageUrl } of tiles) {
    const image = images.get(imageUrl)
    if (!image || !image.complete || image.naturalWidth === 0) continue
    const source = sourceRectForTile(tileset, tile.tileIndex, image)
    ctx.drawImage(image, source.x, source.y, source.w, source.h, Math.round(tile.x * scale), Math.round(tile.y * scale), tileSize, tileSize)
  }
}

/** The section of the image that shows the tile. */
export function sourceRectForTile(tileset: Tileset, tileIndex: number, image: Pick<HTMLImageElement, 'src' | 'naturalWidth' | 'naturalHeight'>) {
  const tileW = Math.max(1, tileset.tileWidth || image.naturalWidth)
  const tileH = Math.max(1, tileset.tileHeight || image.naturalHeight)
  const columns = Math.max(1, tileset.columns || Math.floor(image.naturalWidth / tileW) || 1)
  const usesComposedImage = Boolean(tileset.imageUrl) && image.src.includes(tileset.imageUrl)
  if (!usesComposedImage && tileset.tiles.some((tile) => tile.index === tileIndex && tile.imageUrl === image.src)) {
    return { x: 0, y: 0, w: image.naturalWidth, h: image.naturalHeight }
  }
  return {
    x: (tileIndex % columns) * tileW,
    y: Math.floor(tileIndex / columns) * tileH,
    w: tileW,
    h: tileH,
  }
}
