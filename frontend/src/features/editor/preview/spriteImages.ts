import { withoutBlockedColors } from '../model/colorRemoval'
import { completeEnemyConfig } from '../model/enemies'
import type { Item, Loadout } from '../model/equipment'
import { getSpriteFrameSourceRect, type SpriteDefinition } from '../model/sprite'
import type { EnemyType } from '../model/types'
import type { EnemyKind } from './engine/EnemyEntity'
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

/** Loads each sheet once. Unlike for icons, a damaged image is an error, as for the sprite of the player. */
export async function loadEnemyKinds(enemyTypes: EnemyType[], sprites: SpriteDefinition[], load: (src: string, name: string) => Promise<HTMLImageElement>): Promise<ReadonlyMap<string, EnemyKind>> {
  const used = new Set(enemyTypes.map(({ spriteId }) => spriteId))
  const loaded = new Map(await Promise.all(sprites.filter(({ id }) => used.has(Number(id))).map(async (sprite) => (
    [Number(sprite.id), { sprite, image: withoutBlockedColors(await load(sprite.imageUrl, sprite.name), sprite.blockedColors) }] as const
  ))))
  return new Map(enemyTypes.flatMap(({ id, spriteId, config }) => {
    const source = loaded.get(spriteId)
    return source ? [[id, { ...source, ...completeEnemyConfig(config) }] as const] : []
  }))
}

export const iconSpriteIds = (items: Item[]) => items.flatMap(({ icon }) => (icon ? [icon.spriteId] : []))

/** The other sprites whose art the player holds in actions that belong to an action set. */
export function heldSpriteIds({ actions }: Pick<SpriteDefinition, 'actions'>, loadout: Loadout | null | undefined): number[] {
  const used = new Set(loadout?.actionBindings.map(({ spriteActionId }) => spriteActionId))
  return actions.filter(({ id }) => used.has(id)).flatMap(({ sequences }) => Object.values(sequences)).flatMap((sequence) => (
    'steps' in sequence ? sequence.steps.flatMap(({ held }) => held?.spriteId ?? []) : []
  ))
}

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
