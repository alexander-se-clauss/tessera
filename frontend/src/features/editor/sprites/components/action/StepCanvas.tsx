import { useEffect, useRef } from 'react'
import { type ActorImages, drawActionStep } from '../../../model/actionDrawing'
import type { ResolvedVisualStep } from '../../../model/spriteActions'
import type { PlacedFrame, Size } from '../../../model/spritePlacement'

/** What is needed to draw the steps of an action. */
export type StepScene = { images: ActorImages | null; idle: PlacedFrame | null; baseFrame: Size }

type StepCanvasProps = StepScene & {
  step: ResolvedVisualStep | null
  /** Screen pixels per pixel of the image. */
  scale: number
  label?: string
}

/** Shows a step in the middle of an area of 3×3 base frames. Without a step, it shows the idle pose. */
export function StepCanvas({ step, images, idle, baseFrame, scale, label }: StepCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { width, height } = baseFrame

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    canvas.width = width * 3
    canvas.height = height * 3
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!images) return
    drawActionStep(ctx, step ?? { body: null, parts: [] }, { images, idle, baseFrame: { width, height }, origin: { x: width, y: height } })
  }, [height, idle, images, step, width])

  return (
    <canvas
      ref={canvasRef}
      role={label ? 'img' : undefined}
      aria-label={label}
      style={{ display: 'block', width: width * 3 * scale, height: height * 3 * scale, imageRendering: 'pixelated' }}
    />
  )
}
