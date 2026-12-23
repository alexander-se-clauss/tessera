import { loadImage } from '../../sprites/hooks/useLoadedImage'
import { Box } from '@mui/material'
import { useEffect, useRef } from 'react'
import { drawSpriteFrame } from '../../sprites/utils/drawSpriteFrame'
import type { SpriteFrameSource } from './types'

type SpriteFrameCanvasProps = {
  frame: SpriteFrameSource | null
  scale: number
}

export function SpriteFrameCanvas({ frame, scale }: SpriteFrameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !frame) {
      return
    }

    return loadImage(frame.imageUrl, (image) => {
      drawSpriteFrame(canvas, image, {
        x: frame.srcX, y: frame.srcY, width: frame.srcW, height: frame.srcH,
      }, frame.blockedColors)
    })
  }, [frame])

  if (!frame) {
    return null
  }

  return (
    <Box
      component="canvas"
      ref={canvasRef}
      sx={{
        display: 'block',
        width: frame.srcW * scale,
        height: frame.srcH * scale,
        imageRendering: 'pixelated',
      }}
    />
  )
}
