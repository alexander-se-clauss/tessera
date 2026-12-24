import { Box } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import { useEffect, useRef } from 'react'
import type { ExtractedTile } from '../../../model/types'
import { drawFilteredTile } from '../../../model/tilePixels'
import { placeOnImage, tileImage } from '../uploadedTile'

export function TilePreviewImage({
  tile,
  tileWidth,
  tileHeight,
  size,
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
  sourceOffsetX?: number
  sourceOffsetY?: number
  blockedColors?: string[]
  deletedPixels?: string[]
  draggable?: boolean
  onDragStart?: () => void
  sx?: SxProps<Theme>
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const { url, x, y } = tileImage(tile)
  const sourceX = x + sourceOffsetX
  const sourceY = y + sourceOffsetY
  const isRegion = placeOnImage(tile) !== null

  useEffect(() => {
    if (!isRegion) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const image = new Image()
    image.onload = () => {
      drawFilteredTile(ctx, image, { x: sourceX, y: sourceY, width: tileWidth, height: tileHeight }, { blockedColors, deletedPixels })
    }
    image.src = url
  }, [blockedColors, deletedPixels, isRegion, sourceX, sourceY, tileHeight, tileWidth, url])

  const baseSx: SxProps<Theme> = {
    width: size,
    height: size,
    display: 'block',
    imageRendering: 'pixelated',
  }
  const previewSx: SxProps<Theme> = sx
    ? ([baseSx, ...(Array.isArray(sx) ? sx : [sx])] as SxProps<Theme>)
    : baseSx

  if (!isRegion) {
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
