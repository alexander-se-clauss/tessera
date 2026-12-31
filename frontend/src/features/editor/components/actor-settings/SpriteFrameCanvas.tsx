import { frameBounds } from '../../model/actionDrawing'
import { useActorImages } from '../../sprites/hooks/useActorImages'
import { loadImage } from '../../sprites/hooks/useLoadedImage'
import { drawComposed } from '../../sprites/utils/drawComposed'
import { Box } from '@mui/material'
import { useEffect, useMemo, useRef } from 'react'
import { fitScale } from '../../sprites/utils/frameGeometry'
import { drawSpriteFrame } from '../../sprites/utils/drawSpriteFrame'
import type { SpriteFrameSource } from './types'

type SpriteFrameCanvasProps = {
  frame: SpriteFrameSource | null
  scale: number
}

/** Shows a frame. Its parts can lie outside of the area that the frame takes up in the layout. */
export function SpriteFrameCanvas({ frame, scale }: SpriteFrameCanvasProps) {
  if (!frame?.composed) return <SimpleFrameCanvas frame={frame} scale={scale} />
  const { x, y } = frameBounds(frame.composed.placed, frame.composed.baseFrame)
  return (
    <Box sx={{ position: 'relative', width: frame.srcW * scale, height: frame.srcH * scale }}>
      <Box sx={{ position: 'absolute', left: x * scale, top: y * scale }}><ComposedFrameCanvas frame={frame} composed={frame.composed} scale={scale} /></Box>
    </Box>
  )
}

function ComposedFrameCanvas({ frame: { imageUrl, blockedColors }, composed: { placed, baseFrame, sprites }, scale }: { frame: SpriteFrameSource; composed: NonNullable<SpriteFrameSource['composed']>; scale: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const spriteIds = useMemo(() => (placed.parts ?? []).flatMap(({ spriteId }) => spriteId ?? []), [placed])
  const images = useActorImages(imageUrl, blockedColors, spriteIds, sprites)

  useEffect(() => {
    if (canvasRef.current && images) drawComposed(canvasRef.current, placed, { images, baseFrame, area: frameBounds(placed, baseFrame), scale })
  }, [baseFrame, images, placed, scale])

  return <canvas ref={canvasRef} style={{ display: 'block', imageRendering: 'pixelated' }} />
}

function SimpleFrameCanvas({ frame, scale }: SpriteFrameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !frame) {
      return
    }

    return loadImage(frame.imageUrl, (image) => {
      drawSpriteFrame(canvas, image, {
        x: frame.srcX, y: frame.srcY, width: frame.srcW, height: frame.srcH,
      }, frame.blockedColors, undefined, { flipX: frame.mirrorX, flipY: frame.mirrorY })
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

type FittedSpriteFrameProps = {
  frame: SpriteFrameSource | null
  /** Width and height of the square area for the frame. */
  size: number
}

/** Shows the complete frame as large as possible. */
export function FittedSpriteFrame({ frame, size }: FittedSpriteFrameProps) {
  if (!frame) return null
  if (frame.composed) {
    const bounds = frameBounds(frame.composed.placed, frame.composed.baseFrame)
    return <ComposedFrameCanvas frame={frame} composed={frame.composed} scale={fitScale(bounds, { width: size, height: size })} />
  }
  return <SpriteFrameCanvas frame={frame} scale={fitScale({ width: frame.srcW, height: frame.srcH }, { width: size, height: size })} />
}
