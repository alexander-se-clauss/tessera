import type { ExtractedTile } from '../../model/types'
import type { AnimationFrameRef, GroupDraft, TileOverride } from './types'
import { hasKnownSource, tileImage } from './uploadedTile'

export function resolveAnimationFrames(baseTile: ExtractedTile, override: TileOverride, tiles: ExtractedTile[]): AnimationFrameRef[] {
  const baseFrame: AnimationFrameRef = { tileId: baseTile.id, tileIndex: baseTile.index, x: 0, y: 0 }
  if (override.animationFrames?.length) {
    return override.animationFrames[0]?.tileId === baseTile.id
      ? override.animationFrames
      : [baseFrame, ...override.animationFrames.filter((frame) => frame.tileId !== baseTile.id)]
  }
  const frameIds = override.animationFrameTileIds?.length
    ? [baseTile.id, ...override.animationFrameTileIds.filter((tileId) => tileId !== baseTile.id)]
    : [baseTile.id]
  return frameIds
    .map((tileId) => {
      const tile = tiles.find((candidate) => candidate.id === tileId)
      return tile ? { tileId, tileIndex: tile.index, x: 0, y: 0 } : null
    })
    .filter((frame): frame is AnimationFrameRef => frame != null)
}

export function animationFrameTilesReady(baseTile: ExtractedTile, override: TileOverride, tiles: ExtractedTile[]): boolean {
  const frames = resolveAnimationFrames(baseTile, override, tiles)
  const expectedFrameCount = override.animationFrames?.length ?? override.animationFrameTileIds?.length ?? frames.length
  if (frames.length < expectedFrameCount) return false
  return frames.every((frame) => tiles.some((tile) => tile.id === frame.tileId))
}

/** The pixel settings of a tile in the form in which they are uploaded. */
export function pixelSettings(override: TileOverride | undefined) {
  return { blockedColors: override?.blockedColors ?? [], deletedPixels: override?.deletedPixels ?? [] }
}

export function tileOverridesForFrames(groups: GroupDraft[]): Record<string, TileOverride> {
  const overrides: Record<string, TileOverride> = {}
  for (const group of groups) {
    Object.assign(overrides, (group.metadata.tileOverrides ?? {}) as Record<string, TileOverride>)
  }
  return overrides
}

/**
 * Draws the pixels of all frames without a known source next to each other. The server cuts the other frames out of
 * their source images, so their place stays empty. Null if there is nothing to draw.
 */
export async function createAnimationBlob({ frames, tiles, width, height }: {
  frames: AnimationFrameRef[]
  tiles: ExtractedTile[]
  width: number
  height: number
}): Promise<Blob | null> {
  const drawn = frames.map((frame) => {
    const tile = tiles.find((candidate) => candidate.id === frame.tileId)
    return tile && !hasKnownSource(tile) ? tile : null
  })
  if (!drawn.some(Boolean)) return null
  const canvas = document.createElement('canvas')
  canvas.width = width * frames.length
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  const images = new Map<string, HTMLImageElement>()
  for (const [index, tile] of drawn.entries()) {
    if (!tile) continue
    const { url, x, y } = tileImage(tile)
    const image = images.get(url) ?? await loadImage(`${url}?v=${Date.now()}`)
    images.set(url, image)
    ctx.drawImage(image, x, y, width, height, index * width, 0, width, height)
  }
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png')
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not load tile image.'))
    image.src = src
  })
}
