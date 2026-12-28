import { Box, type SxProps, type Theme } from '@mui/material'
import { useEffect, useRef } from 'react'
import { loadSharedImage } from '../model/sharedImage'
import { drawTile, type PixelSettings } from '../model/tilePixels'

export type TileCanvasProps = {
  imageUrl: string
  /** Omit to draw the entire image. Null preserves a blank map canvas for missing dimensions. */
  section?: { col: number; row: number; tileWidth: number; tileHeight: number; pixels?: PixelSettings } | null
  size: number
  /** Leave it out if the name is next to the picture. */
  label?: string
  sx?: SxProps<Theme>
  onClick?: () => void
}

export function TileCanvas({ imageUrl, section, size, label, sx, onClick }: TileCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { col, row, tileWidth, tileHeight, pixels } = section ?? {}
  const unavailable = section === null

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx || unavailable) return
    return loadSharedImage(imageUrl, (image) => {
      const width = tileWidth ?? image.naturalWidth
      const height = tileHeight ?? image.naturalHeight
      ctx.clearRect(0, 0, size, size)
      ctx.imageSmoothingEnabled = false
      const source = { x: (col ?? 0) * width, y: (row ?? 0) * height, width, height }
      drawTile(ctx, image, source, { x: 0, y: 0, width: size, height: size }, pixels)
    })
  }, [imageUrl, col, row, tileWidth, tileHeight, pixels, size, unavailable])

  return (
    <Box
      component="canvas"
      ref={canvasRef}
      width={size}
      height={size}
      aria-label={label}
      aria-hidden={label === undefined || undefined}
      onClick={onClick}
      sx={[{ imageRendering: 'pixelated' }, ...(Array.isArray(sx) ? sx : [sx ?? {}])]}
    />
  )
}
