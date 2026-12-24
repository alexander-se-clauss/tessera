import { Box } from '@mui/material'
import { useEffect, useRef } from 'react'
import type { ExtractedTile } from '../../../model/types'
import { drawFilteredTile, rgbToHex } from '../../../model/tilePixels'
import { previewPatternSx } from './tilesetEditorStyles'
import { TILE_PREVIEW_EDITOR_SIZE } from './tilesetEditorConstants'

export type PixelEditMode = 'delete' | 'color'

export function PixelEditorCanvas({
  tile,
  tileWidth,
  tileHeight,
  sourceImageUrl,
  sourceOffsetX,
  sourceOffsetY,
  blockedColors,
  deletedPixels,
  mode,
  onTogglePixel,
  onPickColor,
}: {
  tile: ExtractedTile
  tileWidth: number
  tileHeight: number
  sourceImageUrl?: string
  sourceOffsetX: number
  sourceOffsetY: number
  blockedColors: string[]
  deletedPixels: string[]
  mode: PixelEditMode
  onTogglePixel: (x: number, y: number) => void
  onPickColor: (color: string) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const originalImageDataRef = useRef<ImageData | null>(null)
  const isComposedTile = String(tile.hash).startsWith('existing-')
  const occurrence = tile.sourceOccurrences[0]
  const usesSourceSheet = Boolean(sourceImageUrl && occurrence && !isComposedTile)
  const usesComposedSheet = Boolean(isComposedTile && occurrence)
  const sourceX = usesSourceSheet || usesComposedSheet ? (occurrence?.x ?? 0) + sourceOffsetX : 0
  const sourceY = usesSourceSheet || usesComposedSheet ? (occurrence?.y ?? 0) + sourceOffsetY : 0
  const imageUrl = usesSourceSheet ? sourceImageUrl! : tile.imageUrl

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const image = new Image()
    image.onload = () => {
      const sourceCanvas = document.createElement('canvas')
      sourceCanvas.width = tileWidth
      sourceCanvas.height = tileHeight
      const sourceCtx = sourceCanvas.getContext('2d')
      if (sourceCtx) {
        sourceCtx.imageSmoothingEnabled = false
        sourceCtx.drawImage(image, sourceX, sourceY, tileWidth, tileHeight, 0, 0, tileWidth, tileHeight)
        originalImageDataRef.current = sourceCtx.getImageData(0, 0, tileWidth, tileHeight)
      }
      drawFilteredTile(ctx, image, { x: sourceX, y: sourceY, width: tileWidth, height: tileHeight }, { blockedColors, deletedPixels })
    }
    image.src = imageUrl
  }, [blockedColors, deletedPixels, imageUrl, sourceX, sourceY, tileHeight, tileWidth])

  const handlePixelClick = (x: number, y: number) => {
    if (mode === 'delete') {
      onTogglePixel(x, y)
      return
    }
    const imageData = originalImageDataRef.current
    if (!imageData) return
    const offset = (y * tileWidth + x) * 4
    if (imageData.data[offset + 3] === 0) return
    onPickColor(rgbToHex(imageData.data[offset], imageData.data[offset + 1], imageData.data[offset + 2]))
  }

  return (
    <Box sx={{ width: '100%', minWidth: 0, overflowX: 'hidden', border: '1px solid rgba(255,255,255,0.08)', p: 1.25, boxSizing: 'border-box', display: 'grid', placeItems: 'center', ...previewPatternSx }}>
      <Box sx={{ position: 'relative', width: '100%', maxWidth: TILE_PREVIEW_EDITOR_SIZE, minWidth: 0, aspectRatio: `${tileWidth} / ${tileHeight}`, overflow: 'hidden' }}>
        <Box component="canvas" ref={canvasRef} width={tileWidth} height={tileHeight} sx={{ width: '100%', height: '100%', display: 'block', imageRendering: 'pixelated' }} />
        <Box sx={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: `repeat(${tileWidth}, 1fr)`, gridTemplateRows: `repeat(${tileHeight}, 1fr)` }}>
        {Array.from({ length: tileWidth * tileHeight }, (_, index) => {
          const x = index % tileWidth
          const y = Math.floor(index / tileWidth)
          const removed = deletedPixels.includes(`${x},${y}`)
          return (
            <Box
              key={`${x}-${y}`}
              onClick={() => handlePixelClick(x, y)}
              sx={{
                borderRight: x < tileWidth - 1 ? '1px solid rgba(255,255,255,0.07)' : 'none',
                borderBottom: y < tileHeight - 1 ? '1px solid rgba(255,255,255,0.07)' : 'none',
                bgcolor: removed ? 'rgba(77,156,255,0.32)' : 'transparent',
                cursor: mode === 'delete' ? 'crosshair' : 'copy',
                '&:hover': {
                  bgcolor: removed ? 'rgba(77,156,255,0.42)' : 'rgba(255,255,255,0.08)',
                },
              }}
            />
          )
        })}
        </Box>
      </Box>
    </Box>
  )
}
