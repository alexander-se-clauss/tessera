import { type ActorImages, drawFrame, type SpriteImage } from '../../model/actionDrawing'
import { npcFrameOffset } from '../../model/npcs'
import { getSpriteFrameSourceRect, type SpriteDefinition } from '../../model/sprite'
import type { PlacedFrame } from '../../model/spritePlacement'
import { idlePose } from '../../model/spriteAnimation'
import type { GameMap, PlacedNpc } from '../../model/types'

export type NpcSprites = ReadonlyMap<number, { sprite: SpriteDefinition; image: SpriteImage }>

/** The picture of an NPC. It never moves. `CollisionMap` blocks its cell. */
export class NpcFigure {
  /** The upper left corner of the frame on the map. */
  readonly pixelX: number
  readonly pixelY: number
  /** For the drawing order. An NPC stands on its whole cell. */
  readonly collisionOffsetY: number
  readonly collisionHeight: number
  readonly image: SpriteImage
  private readonly pose: PlacedFrame
  private readonly baseFrame: { width: number; height: number }
  private readonly partImages: ActorImages['held']

  constructor(npc: PlacedNpc, { sprite, image }: { sprite: SpriteDefinition; image: SpriteImage }, pose: PlacedFrame, map: Pick<GameMap, 'tileWidth' | 'tileHeight'>, partImages: ActorImages['held']) {
    this.partImages = partImages
    this.baseFrame = { width: sprite.baseFrameWidth, height: sprite.baseFrameHeight }
    const offset = npcFrameOffset(getSpriteFrameSourceRect(pose.frame, sprite.baseFrameWidth, sprite.baseFrameHeight), map)
    this.pixelX = npc.x * map.tileWidth + offset.x
    this.pixelY = npc.y * map.tileHeight + offset.y
    this.collisionOffsetY = -offset.y
    this.collisionHeight = map.tileHeight
    this.image = image
    this.pose = pose
  }

  drawAt(ctx: CanvasRenderingContext2D, image: SpriteImage, x: number, y: number): void {
    drawFrame(ctx, this.pose, { images: { sprite: image, held: this.partImages }, baseFrame: this.baseFrame, origin: { x, y } })
  }
}

/** The NPCs of a map that can be drawn. One without an image or a frame is left out, but it still blocks its cell. */
export function npcFigures(map: Pick<GameMap, 'tileWidth' | 'tileHeight'> & Partial<Pick<GameMap, 'npcs'>>, sprites: NpcSprites): NpcFigure[] {
  const partImages = new Map([...sprites].map(([id, { image }]) => [id, image]))
  return (map.npcs ?? []).flatMap((npc) => {
    const source = sprites.get(npc.spriteId)
    const pose = source && idlePose(source.sprite, npc.facing)
    return pose ? [new NpcFigure(npc, source, pose, map, partImages)] : []
  })
}
