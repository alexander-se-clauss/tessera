import { applyColorRemoval } from '../../model/colorRemoval'

export function drawSpriteFrame(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  { x, y, width, height }: { x: number; y: number; width: number; height: number },
  blockedColors: string[] = [],
  displayScale?: number,
  isFlipped = false,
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
  if (isFlipped) {
    ctx.save()
    ctx.translate(width, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(image, x, y, width, height, 0, 0, width, height)
  if (isFlipped) ctx.restore()
  applyColorRemoval(ctx, width, height, blockedColors)
}
