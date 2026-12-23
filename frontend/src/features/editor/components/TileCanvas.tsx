import { Box, type SxProps, type Theme } from '@mui/material'
import { useEffect, useRef } from 'react'

export type TileCanvasProps = {
  imageUrl: string
  /** Omit to draw the entire image. Null preserves a blank map canvas for missing dimensions. */
  section?: { col: number; row: number; tileWidth: number; tileHeight: number } | null
  size: number
  label: string
  sx?: SxProps<Theme>
  onClick?: () => void
}

export function TileCanvas({ imageUrl, section, size, label, sx, onClick }: TileCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { col, row, tileWidth, tileHeight } = section ?? {}
  const unavailable = section === null

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx || unavailable) return
    const image = new Image()
    image.onload = () => {
      const width = tileWidth ?? image.naturalWidth
      const height = tileHeight ?? image.naturalHeight
      ctx.clearRect(0, 0, size, size)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(image, (col ?? 0) * width, (row ?? 0) * height, width, height, 0, 0, size, size)
    }
    image.src = imageUrl
    return () => { image.onload = null }
  }, [imageUrl, col, row, tileWidth, tileHeight, size, unavailable])

  return (
    <Box
      component="canvas"
      ref={canvasRef}
      width={size}
      height={size}
      aria-label={label}
      onClick={onClick}
      sx={[{ imageRendering: 'pixelated' }, ...(Array.isArray(sx) ? sx : [sx ?? {}])]}
    />
  )
}
