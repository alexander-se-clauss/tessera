import type { SpriteFrame } from '../../model/sprite'
import { applyColorRemoval } from '../../model/colorRemoval'

export function drawSpriteFrame(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  { x, y, width, height }: { x: number; y: number; width: number; height: number },
  blockedColors: string[] = [],
  displayScale?: number,
  { flipX = false, flipY = false }: Pick<SpriteFrame, 'flipX' | 'flipY'> = {},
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
  if (flipX || flipY) {
    ctx.save()
    ctx.translate(flipX ? width : 0, flipY ? height : 0)
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1)
  }
  ctx.drawImage(image, x, y, width, height, 0, 0, width, height)
  if (flipX || flipY) ctx.restore()
  applyColorRemoval(ctx, width, height, blockedColors)
}
