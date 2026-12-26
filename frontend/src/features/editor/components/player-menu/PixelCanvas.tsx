import { Box } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import { useEffect, useRef } from 'react'

type PixelCanvasProps = {
  /** What it shows, or nothing if a text next to it already says it. */
  label?: string
  width: number
  height: number
  /** Called after every rendering. */
  draw: (ctx: CanvasRenderingContext2D) => void
  sx?: SxProps<Theme>
}

/** Shows what the game draws. The size on the screen comes from `sx`. */
export function PixelCanvas({ label, width, height, draw, sx }: PixelCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, width, height)
    draw(ctx)
  })

  return (
    <Box
      component="canvas"
      ref={ref}
      width={width}
      height={height}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      sx={{ display: 'block', flexShrink: 0, imageRendering: 'pixelated', ...sx }}
    />
  )
}
