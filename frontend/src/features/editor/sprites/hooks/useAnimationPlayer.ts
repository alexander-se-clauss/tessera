import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { SpriteFrame } from '../types/sprite'
import { getSpriteFrameSourceRect } from '../types/sprite'
import { drawSpriteFrame } from '../utils/drawSpriteFrame'
import type { ActorImages } from '../../model/actionDrawing'
import type { PlacedFrame } from '../../model/spritePlacement'
import { drawComposed, framesArea } from '../utils/drawComposed'
import { fitScale, type Size } from '../utils/frameGeometry'

type AnimationOptions = {
  baseFrameWidth: number
  baseFrameHeight: number
  displayScale?: number
  /** Space for the preview. Larger frames are scaled down to fit. */
  previewSize?: Size
  blockedColors?: string[]
  /** Draws the frames with their parts instead. Null images are still loading. */
  composed?: { images: ActorImages | null; frames: PlacedFrame[] }
}

function clearCanvas(canvas: HTMLCanvasElement | null) {
  if (!canvas) {
    return
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  canvas.width = 0
  canvas.height = 0
  canvas.style.width = '0px'
  canvas.style.height = '0px'
}

function drawFrame(
  canvas: HTMLCanvasElement | null,
  imageEl: HTMLImageElement | null,
  frame: SpriteFrame | undefined,
  index: number,
  options: AnimationOptions,
) {
  if (!canvas || !imageEl || !frame) {
    clearCanvas(canvas)
    return
  }

  const src = getSpriteFrameSourceRect(frame, options.baseFrameWidth, options.baseFrameHeight)
  const { displayScale = 1, previewSize, composed } = options
  if (composed) {
    const { images, frames } = composed
    const baseFrame = { width: options.baseFrameWidth, height: options.baseFrameHeight }
    // The same area for all frames, so that the picture does not jump.
    const area = framesArea(frames, baseFrame)
    if (images && frames[index]) drawComposed(canvas, frames[index], { images, baseFrame, area, scale: previewSize ? fitScale(area, previewSize, displayScale) : displayScale })
    return
  }
  drawSpriteFrame(canvas, imageEl, src, options.blockedColors, previewSize ? fitScale(src, previewSize, displayScale) : displayScale, frame)
}

export function useAnimationPlayer(
  frames: SpriteFrame[],
  imageEl: HTMLImageElement | null,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  options: AnimationOptions,
) {
  const [playing, setPlaying] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }

    if (!imageEl || frames.length === 0 || currentIndex >= frames.length) {
      clearCanvas(canvas)
      return
    }

    drawFrame(canvas, imageEl, frames[currentIndex], currentIndex, options)
  }, [canvasRef, currentIndex, frames, imageEl, options])

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }

    if (!playing || frames.length === 0) {
      return
    }

    const tick = (index: number) => {
      setCurrentIndex(index)
      drawFrame(canvasRef.current, imageEl, frames[index], index, options)
      timerRef.current = setTimeout(() => tick((index + 1) % frames.length), frames[index].duration)
    }

    tick(currentIndex)

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
    }
  }, [canvasRef, currentIndex, frames, imageEl, options, playing])

  return { playing, setPlaying, currentIndex, setCurrentIndex }
}
