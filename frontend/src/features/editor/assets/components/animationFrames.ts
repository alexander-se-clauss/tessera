import type { ExtractedTile } from '../../model/types'
import type { AnimationFrameRef, GroupDraft, TileOverride } from './types'
import { tileImage } from './uploadedTile'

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

/** Draws the frames next to each other, with the original pixels of the image that each tile comes from. */
export async function createAnimationBlob({
  frames,
  tiles,
  tileOverrides,
  width,
  height,
}: {
  frames: AnimationFrameRef[]
  tiles: ExtractedTile[]
  tileOverrides: Record<string, TileOverride>
  width: number
  height: number
}): Promise<Blob | null> {
  if (frames.length === 0) return null
  const canvas = document.createElement('canvas')
  canvas.width = width * frames.length
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const renderCtx = ctx
  renderCtx.imageSmoothingEnabled = false
  renderCtx.clearRect(0, 0, canvas.width, canvas.height)

  const fileUrls = new Map<File, string>()
  const imageCache = new Map<string, HTMLImageElement>()
  try {
    for (const [index, frame] of frames.entries()) {
      const tile = tiles.find((candidate) => candidate.id === frame.tileId)
      if (!tile) continue
      await drawFrame(frame, index, tile)
    }
  } finally {
    for (const url of fileUrls.values()) URL.revokeObjectURL(url)
  }

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png')
  })

  function fileUrl(file: File): string {
    const url = fileUrls.get(file) ?? URL.createObjectURL(file)
    fileUrls.set(file, url)
    return url
  }

  async function drawFrame(frame: AnimationFrameRef, index: number, tile: ExtractedTile): Promise<void> {
    const tileOverride = tileOverrides[String(tile.id)] ?? {}
    const sourceUrl = tile.source ? fileUrl(tile.source.file) : `${tile.imageUrl}?v=${Date.now()}`
    const image = imageCache.get(sourceUrl) ?? await loadImage(sourceUrl)
    imageCache.set(sourceUrl, image)
    const { x, y } = tileImage(tile)
    const sourceX = x + (tile.source ? Number(tileOverride.sourceOffsetX ?? 0) : 0) + Number(frame.x ?? 0)
    const sourceY = y + (tile.source ? Number(tileOverride.sourceOffsetY ?? 0) : 0) + Number(frame.y ?? 0)
    const destX = index * width
    renderCtx.drawImage(image, sourceX, sourceY, width, height, destX, 0, width, height)
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not load tile image.'))
    image.src = src
  })
}
