import { withoutBlockedColors } from '../model/colorRemoval'
import type { Item } from '../model/equipment'
import { getSpriteFrameSourceRect, type SpriteDefinition } from '../model/sprite'
import type { ItemIcons } from './engine/types'

export type SpriteImages = ReadonlyMap<number, { sprite: SpriteDefinition; image: HTMLCanvasElement }>

/** Loads the sheets of these sprites. The game also works without one of them, so deleted sprites and damaged images are left out. */
export async function loadSpriteImages(ids: Iterable<number>, sprites: SpriteDefinition[], load: (src: string, name: string) => Promise<HTMLImageElement>): Promise<SpriteImages> {
  const used = new Set(ids)
  const loaded = await Promise.all(sprites.filter(({ id }) => used.has(Number(id))).map(async (sprite) => {
    const image = await load(sprite.imageUrl, sprite.name).catch(() => null)
    return image ? [[Number(sprite.id), { sprite, image: withoutBlockedColors(image, sprite.blockedColors) }] as const] : []
  }))
  return new Map(loaded.flat())
}

export const iconSpriteIds = (items: Item[]) => items.flatMap(({ icon }) => (icon ? [icon.spriteId] : []))

/** Cuts the icons of the items out of the sheets. */
export function itemIcons(items: Item[], images: SpriteImages): ItemIcons {
  return new Map(items.flatMap(({ id, icon }) => {
    const source = icon && images.get(icon.spriteId)
    if (!source) return []
    const { x, y, width, height } = getSpriteFrameSourceRect(icon.frame, source.sprite.baseFrameWidth, source.sprite.baseFrameHeight)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')?.drawImage(source.image, x, y, width, height, 0, 0, width, height)
    return [[id, canvas] as const]
  }))
}
