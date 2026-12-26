import type { SpriteFrame } from '../../model/sprite'
import { applyColorRemoval } from '../../model/colorRemoval'

export function drawSpriteFrame(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  { x, y, width, height }: { x: number; y: number; width: number; height: number },
  blockedColors: string[] = [],
  displayScale?: number,
  { flip: legacyFlip, flipX: flip = legacyFlip ?? false, flipY = false }: Pick<SpriteFrame, 'flip' | 'flipX' | 'flipY'> = {},
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  canvas.width = width
  canvas.height = height
  if (displayScale !== undefined) {
    canvas.style.width = `${width * displayScale}px`
    canvas.style.height = `${height * displayScale}px`
  }
  ctx.clearRect(0, 0, width, height)
  ctx.imageSmoothingEnabled = false
  if (flip || flipY) {
    ctx.save()
    ctx.translate(flip ? width : 0, flipY ? height : 0)
    ctx.scale(flip ? -1 : 1, flipY ? -1 : 1)
  }
  ctx.drawImage(image, x, y, width, height, 0, 0, width, height)
  if (flip || flipY) ctx.restore()
  applyColorRemoval(ctx, width, height, blockedColors)
}
