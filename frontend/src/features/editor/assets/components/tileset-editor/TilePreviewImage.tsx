import { Box } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import { useEffect, useRef } from 'react'
import type { ExtractedTile } from '../../../model/types'
import { drawFilteredTile } from '../../../model/tilePixels'

export function TilePreviewImage({
  tile,
  tileWidth,
  tileHeight,
  size,
  sourceImageUrl,
  sourceOffsetX = 0,
  sourceOffsetY = 0,
  blockedColors,
  deletedPixels,
  draggable = false,
  onDragStart,
  sx,
}: {
  tile: ExtractedTile
  tileWidth: number
  tileHeight: number
  size: number | string
  sourceImageUrl?: string
  sourceOffsetX?: number
  sourceOffsetY?: number
  blockedColors?: string[]
  deletedPixels?: string[]
  draggable?: boolean
  onDragStart?: () => void
  sx?: SxProps<Theme>
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const isComposedTile = String(tile.hash).startsWith('existing-')
  const occurrence = tile.sourceOccurrences[0]
  const occurrenceX = (occurrence?.x ?? 0) + sourceOffsetX
  const occurrenceY = (occurrence?.y ?? 0) + sourceOffsetY
  const canRenderSourceCrop = Boolean(sourceImageUrl && occurrence && !isComposedTile)
  const canRenderComposedCrop = Boolean(isComposedTile && occurrence)

  useEffect(() => {
    if (!canRenderSourceCrop && !canRenderComposedCrop) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const image = new Image()
    image.onload = () => {
      drawFilteredTile(ctx, image, { x: occurrenceX, y: occurrenceY, width: tileWidth, height: tileHeight }, { blockedColors, deletedPixels })
    }
    image.src = canRenderSourceCrop ? sourceImageUrl! : tile.imageUrl
  }, [blockedColors, canRenderComposedCrop, canRenderSourceCrop, deletedPixels, occurrenceX, occurrenceY, sourceImageUrl, tile.imageUrl, tileHeight, tileWidth])

  const baseSx: SxProps<Theme> = {
    width: size,
    height: size,
    display: 'block',
    imageRendering: 'pixelated',
  }
  const previewSx: SxProps<Theme> = sx
    ? ([baseSx, ...(Array.isArray(sx) ? sx : [sx])] as SxProps<Theme>)
    : baseSx

  if (!canRenderSourceCrop && !canRenderComposedCrop) {
    return (
      <Box
        component="img"
        src={tile.imageUrl}
        alt={`tile-${tile.index}`}
        draggable={draggable}
        onDragStart={onDragStart}
        sx={previewSx}
      />
    )
  }

  return (
    <Box
      component="canvas"
      ref={canvasRef}
      width={tileWidth}
      height={tileHeight}
      draggable={draggable}
      onDragStart={onDragStart}
      sx={previewSx}
    />
  )
}
