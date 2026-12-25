import { regionsAt } from '../../assets/components/sourceRegionTiles'
import type { SpriteFrame } from '../types/sprite'

export type Point = { x: number; y: number }
export type FrameRect = Point & { w: number; h: number }
export type Size = { width: number; height: number }

/** The largest scale at which the complete frame fits into the box, at most `maxScale`. */
export function fitScale(frame: Size, box: Size, maxScale = Infinity) {
  return Math.min(box.width / frame.width, box.height / frame.height, maxScale)
}

export function clampSingleRect(point: Point, imageWidth: number, imageHeight: number, baseFrameWidth: number, baseFrameHeight: number) {
  return {
    x: Math.max(0, Math.min(Math.max(0, imageWidth - baseFrameWidth), Math.floor(point.x))),
    y: Math.max(0, Math.min(Math.max(0, imageHeight - baseFrameHeight), Math.floor(point.y))),
    w: Math.min(baseFrameWidth, imageWidth),
    h: Math.min(baseFrameHeight, imageHeight),
  }
}

/** The complete grid cell at the point, or null if the image is smaller than one frame. */
export function gridCellRect(point: Point, imageWidth: number, imageHeight: number, baseFrameWidth: number, baseFrameHeight: number): FrameRect | null {
  const [cell] = regionsAt(point, {
    image: { width: imageWidth, height: imageHeight },
    tile: { width: baseFrameWidth, height: baseFrameHeight },
    columns: 1,
    rows: 1,
    isSnapping: true,
  })
  return cell ? { x: cell.sourceX, y: cell.sourceY, w: cell.width, h: cell.height } : null
}

export function makeDragRect(startPoint: Point, currentPoint: Point, imageWidth: number, imageHeight: number) {
  const rawX = Math.min(startPoint.x, currentPoint.x)
  const rawY = Math.min(startPoint.y, currentPoint.y)
  const rawMaxX = Math.max(startPoint.x, currentPoint.x)
  const rawMaxY = Math.max(startPoint.y, currentPoint.y)
  const x = Math.max(0, Math.min(imageWidth - 1, Math.floor(rawX)))
  const y = Math.max(0, Math.min(imageHeight - 1, Math.floor(rawY)))
  const maxX = Math.max(x + 1, Math.min(imageWidth, Math.ceil(rawMaxX)))
  const maxY = Math.max(y + 1, Math.min(imageHeight, Math.ceil(rawMaxY)))

  return {
    x,
    y,
    w: Math.max(1, maxX - x),
    h: Math.max(1, maxY - y),
  }
}

export function makeFrame(rect: FrameRect): SpriteFrame {
  return {
    col: 0,
    row: 0,
    spanX: 1,
    spanY: 1,
    offsetX: 0,
    offsetY: 0,
    pixelX: rect.x,
    pixelY: rect.y,
    pixelW: rect.w,
    pixelH: rect.h,
    duration: 150,
  }
}

export function framesMatch(left: SpriteFrame, right: SpriteFrame) {
  return (
    left.col === right.col &&
    left.row === right.row &&
    left.spanX === right.spanX &&
    left.spanY === right.spanY &&
    left.offsetX === right.offsetX &&
    left.offsetY === right.offsetY &&
    left.pixelX === right.pixelX &&
    left.pixelY === right.pixelY &&
    left.pixelW === right.pixelW &&
    left.pixelH === right.pixelH
  )
}
