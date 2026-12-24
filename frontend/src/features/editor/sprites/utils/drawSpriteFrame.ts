import { applyColorRemoval } from '../../model/colorRemoval'

export function drawSpriteFrame(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  { x, y, width, height }: { x: number; y: number; width: number; height: number },
  blockedColors: string[] = [],
  displayScale?: number,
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
  ctx.drawImage(image, x, y, width, height, 0, 0, width, height)
  applyColorRemoval(ctx, width, height, blockedColors)
}
