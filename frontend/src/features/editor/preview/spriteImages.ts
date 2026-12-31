import { withoutBlockedColors } from '../model/colorRemoval'
import { completeEnemyConfig } from '../model/enemies'
import type { Item } from '../model/equipment'
import { getSpriteFrameSourceRect, type SpriteDefinition } from '../model/sprite'
import { actionSpriteIds, stateSpriteIds } from '../model/spriteParts'
import type { EnemyType, GameMap, ObjectType } from '../model/types'
import type { EnemyKind } from './engine/EnemyEntity'
import type { ItemIcons } from './engine/types'

export type SpriteImages = ReadonlyMap<number, { sprite: SpriteDefinition; image: HTMLCanvasElement }>

/** Loads the sheets of these sprites. The game also works without one of them, so deleted sprites and damaged images are left out. */
export async function loadSpriteImages(ids: Iterable<number>, sprites: SpriteDefinition[], load: (src: string, name: string) => Promise<HTMLImageElement>): Promise<SpriteImages> {
  const used = new Set(ids)
  const loaded = await Promise.all(sprites.filter(({ id }) => used.has(Number(id))).map(async (sprite) => {
    const image = await load(sprite.imageUrl, sprite.name).then((sheet) => withoutBlockedColors(sheet, sprite.blockedColors)).catch(() => null)
    return image ? [[Number(sprite.id), { sprite, image }] as const] : []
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

/** In all phases of the story. */
export const npcSpriteIds = ({ npcs, phases }: Partial<Pick<GameMap, 'npcs' | 'phases'>>) => [
  ...(npcs ?? []).map(({ spriteId }) => spriteId),
  ...(phases ?? []).flatMap((phase) => [
    ...phase.npcs.added.map(({ spriteId }) => spriteId),
    ...phase.npcs.changed.flatMap(({ fields }) => (typeof fields.spriteId === 'number' ? [fields.spriteId] : [])),
  ]),
]

/** For what the tiles show when their objects are destroyed. The types need the settings of their tiles, see `resolveObjectTypes`. */
export const destructionEffectSpriteIds = (objectTypes: ObjectType[]) => objectTypes.flatMap(({ config }) => config.contactReactions?.destructionEffect?.spriteId ?? [])

/** The other sprites whose art is held in these actions of a sprite. */
export function heldSpriteIds({ actions }: Pick<SpriteDefinition, 'actions'>, spriteActionIds: Iterable<string>): number[] {
  const used = new Set(spriteActionIds)
  return actionSpriteIds(actions.filter(({ id }) => used.has(id)))
}

/** These sprites and the ones that the parts of their states are cut from. */
export function withPartSprites(ids: number[], sprites: SpriteDefinition[]): number[] {
  const used = new Set(ids)
  return [...ids, ...sprites.filter(({ id }) => used.has(Number(id))).flatMap(({ states }) => stateSpriteIds(states))]
}

/** The other sprites whose art enemies show in their states and attacks. */
export function enemyHeldSpriteIds(enemyTypes: EnemyType[], sprites: SpriteDefinition[]): number[] {
  return enemyTypes.flatMap(({ spriteId, config }) => {
    const sprite = sprites.find(({ id }) => Number(id) === spriteId)
    const entries = completeEnemyConfig(config).attacks.flatMap(({ sequence }) => sequence)
    return sprite ? [...stateSpriteIds(sprite.states), ...heldSpriteIds(sprite, entries.flatMap((entry) => (entry.type === 'action' ? [entry.spriteActionId] : [])))] : []
  })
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
