import { type ActorImages, drawFrame, frameBounds } from '../../model/actionDrawing'
import type { PlacedFrame, Size } from '../../model/spritePlacement'

type Area = Size & { x: number; y: number }

/** The area that contains all of these frames with their parts, relative to the base frame. */
export function framesArea(frames: PlacedFrame[], baseFrame: Size): Area {
  const areas = frames.map((placed) => frameBounds(placed, baseFrame))
  const [x, y] = [Math.min(...areas.map((area) => area.x)), Math.min(...areas.map((area) => area.y))]
  return { x, y, width: Math.max(...areas.map((area) => area.x + area.width)) - x, height: Math.max(...areas.map((area) => area.y + area.height)) - y }
}

/** Shows an area of a frame with its parts on a canvas of its own, drawn as in the game. */
export function drawComposed(canvas: HTMLCanvasElement, placed: PlacedFrame, { images, baseFrame, area, scale }: { images: ActorImages; baseFrame: Size; area: Area; scale: number }) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.width = area.width
  canvas.height = area.height
  canvas.style.width = `${area.width * scale}px`
  canvas.style.height = `${area.height * scale}px`
  ctx.clearRect(0, 0, area.width, area.height)
  drawFrame(ctx, placed, { images, baseFrame, origin: { x: -area.x, y: -area.y } })
}
