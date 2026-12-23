export function drawFilteredTile(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  sourceX: number,
  sourceY: number,
  tileWidth: number,
  tileHeight: number,
  blockedColors: string[],
  deletedPixels: string[],
) {
  ctx.clearRect(0, 0, tileWidth, tileHeight)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(image, sourceX, sourceY, tileWidth, tileHeight, 0, 0, tileWidth, tileHeight)
  if (blockedColors.length === 0 && deletedPixels.length === 0) return

  const imageData = ctx.getImageData(0, 0, tileWidth, tileHeight)
  const blocked = new Set(blockedColors.map((color) => normalizeColorHex(color)).filter((color): color is string => Boolean(color)))
  const deleted = new Set(deletedPixels)
  for (let y = 0; y < tileHeight; y += 1) {
    for (let x = 0; x < tileWidth; x += 1) {
      const offset = (y * tileWidth + x) * 4
      const color = rgbToHex(imageData.data[offset], imageData.data[offset + 1], imageData.data[offset + 2])
      if (deleted.has(`${x},${y}`) || blocked.has(color)) {
        imageData.data[offset + 3] = 0
      }
    }
  }
  ctx.putImageData(imageData, 0, 0)
}

export function normalizeColorHex(color: string) {
  const value = color.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(value)) return value
  if (/^[0-9a-f]{6}$/.test(value)) return `#${value}`
  return null
}

export function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`
}
