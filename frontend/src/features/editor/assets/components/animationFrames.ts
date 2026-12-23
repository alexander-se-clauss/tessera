import type { ExtractedTile } from '../../model/types'
import type { AnimationFrameRef, GroupDraft, TileOverride } from './types'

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

export function tileOverridesForFrames(groups: GroupDraft[]): Record<string, TileOverride> {
  const overrides: Record<string, TileOverride> = {}
  for (const group of groups) {
    Object.assign(overrides, (group.metadata.tileOverrides ?? {}) as Record<string, TileOverride>)
  }
  return overrides
}

/** Draws the frames next to each other, without the blocked colors and deleted pixels of their tiles. */
export async function createFilteredAnimationBlob({
  frames,
  tiles,
  tileOverrides,
  sourceFile,
  width,
  height,
}: {
  frames: AnimationFrameRef[]
  tiles: ExtractedTile[]
  tileOverrides: Record<string, TileOverride>
  sourceFile: File | null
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

  const sourceFileUrl = sourceFile ? URL.createObjectURL(sourceFile) : null
  const imageCache = new Map<string, HTMLImageElement>()
  try {
    for (const [index, frame] of frames.entries()) {
      const tile = tiles.find((candidate) => candidate.id === frame.tileId)
      if (!tile) continue
      await drawFrame(frame, index, tile)
    }
  } finally {
    if (sourceFileUrl) URL.revokeObjectURL(sourceFileUrl)
  }

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png')
  })

  async function drawFrame(frame: AnimationFrameRef, index: number, tile: ExtractedTile): Promise<void> {
    const tileOverride = tileOverrides[String(tile.id)] ?? {}
    const isExistingTile = String(tile.hash).startsWith('existing-')
    const sourceUrl = isExistingTile ? `${tile.imageUrl}?v=${Date.now()}` : sourceFileUrl
    if (!sourceUrl) return
    const image = imageCache.get(sourceUrl) ?? await loadImage(sourceUrl)
    imageCache.set(sourceUrl, image)
    const occurrence = tile.sourceOccurrences[0]
    const sourceX = (occurrence?.x ?? 0) + (isExistingTile ? 0 : Number(tileOverride.sourceOffsetX ?? 0)) + Number(frame.x ?? 0)
    const sourceY = (occurrence?.y ?? 0) + (isExistingTile ? 0 : Number(tileOverride.sourceOffsetY ?? 0)) + Number(frame.y ?? 0)
    const destX = index * width
    renderCtx.drawImage(image, sourceX, sourceY, width, height, destX, 0, width, height)
    applyPixelFilters(renderCtx, destX, 0, width, height, tileOverride.blockedColors ?? [], tileOverride.deletedPixels ?? [])
  }

  function applyPixelFilters(
    targetCtx: CanvasRenderingContext2D,
    offsetX: number,
    offsetY: number,
    frameWidth: number,
    frameHeight: number,
    blockedColors: string[],
    deletedPixels: string[],
  ) {
    if (blockedColors.length === 0 && deletedPixels.length === 0) return
    const imageData = targetCtx.getImageData(offsetX, offsetY, frameWidth, frameHeight)
    const blocked = new Set(blockedColors.map(normalizeColorHex).filter((color): color is string => Boolean(color)))
    const deleted = new Set(deletedPixels)
    for (let y = 0; y < frameHeight; y += 1) {
      for (let x = 0; x < frameWidth; x += 1) {
        const offset = (y * frameWidth + x) * 4
        const color = rgbToHex(imageData.data[offset], imageData.data[offset + 1], imageData.data[offset + 2])
        if (deleted.has(`${x},${y}`) || blocked.has(color)) {
          imageData.data[offset + 3] = 0
        }
      }
    }
    targetCtx.putImageData(imageData, offsetX, offsetY)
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

function normalizeColorHex(color: string) {
  const value = color.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(value)) return value
  if (/^[0-9a-f]{6}$/.test(value)) return `#${value}`
  return null
}

function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`
}
