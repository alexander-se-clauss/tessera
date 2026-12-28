import { IconLabel } from '../IconLabel'
import { FittedSpriteFrame } from './SpriteFrameCanvas'
import type { SpriteFrameSource } from './types'

/** The name of a sprite, or of something that looks like it, with its front-facing idle frame. */
export function SpriteLabel({ name, frame }: { name: string; frame: SpriteFrameSource | null }) {
  return <IconLabel icon={<FittedSpriteFrame frame={frame} size={24} />}>{name}</IconLabel>
}
