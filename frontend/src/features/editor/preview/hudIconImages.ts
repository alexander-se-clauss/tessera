import { HUD_ICON_NAMES, type HudSettings } from '../model/hudSettings'
import { getSpriteFrameSourceRect } from '../model/sprite'
import { HUD_ICONS, type HudIconImages } from './engine/hudIcons'
import type { SpriteImages } from './spriteImages'

type Area = { x: number; y: number; width: number; height: number }

export function hudIconSpriteIds(settings: HudSettings | null): number[] {
  return [...new Set(HUD_ICON_NAMES.flatMap((name) => settings?.icons?.[name]?.spriteId ?? []))]
}

/**
 * Prepares the custom icons, so that drawing the HUD only copies them. An icon is left out, and therefore drawn,
 * if its sprite is missing or its frame is not on the sheet.
 */
export function hudIconImages(settings: HudSettings | null, images: SpriteImages): HudIconImages {
  return Object.fromEntries(HUD_ICON_NAMES.flatMap((name) => {
    const icon = settings?.icons?.[name]
    const source = icon && images.get(icon.spriteId)
    if (!source) return []
    const { baseFrameWidth, baseFrameHeight } = source.sprite
    const image = fitted(source.image, getSpriteFrameSourceRect(icon.frame, baseFrameWidth, baseFrameHeight), HUD_ICONS[name])
    return image ? [[name, image]] : []
  }))
}

function fitted(sheet: HTMLCanvasElement, area: Area, box: { width: number; height: number }): HTMLCanvasElement | null {
  const isOnSheet = area.width > 0 && area.height > 0 && area.x >= 0 && area.y >= 0
    && area.x + area.width <= sheet.width && area.y + area.height <= sheet.height
  if (!isOnSheet) return null

  const canvas = document.createElement('canvas')
  canvas.width = box.width
  canvas.height = box.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const fit = Math.min(box.width / area.width, box.height / area.height)
  // Small frames only grow by whole pixels. Otherwise, their pixels would have different sizes.
  const scale = fit >= 1 ? Math.floor(fit) : fit
  const width = Math.max(1, Math.round(area.width * scale))
  const height = Math.max(1, Math.round(area.height * scale))
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(
    sheet, area.x, area.y, area.width, area.height,
    Math.floor((box.width - width) / 2), Math.floor((box.height - height) / 2), width, height,
  )
  return canvas
}
