import CategoryIcon from '@mui/icons-material/CategoryOutlined'
import { Box } from '@mui/material'
import { useMemo } from 'react'
import type { Item } from '../../model/equipment'
import { resolveFrameSource } from '../actor-settings/spriteOptions'
import { FittedSpriteFrame } from '../actor-settings/SpriteFrameCanvas'
import type { SpriteOption } from '../actor-settings/types'

/** The menu icon of an item, or a neutral symbol if it has none. */
export function ItemIcon({ item, sprites, size = 28 }: { item: Pick<Item, 'icon'>; sprites: SpriteOption[]; size?: number }) {
  const { icon } = item
  const sprite = sprites.find(({ id }) => id === icon?.spriteId)?.sprite
  const frame = useMemo(() => (sprite && icon ? resolveFrameSource(sprite, icon.frame) : null), [icon, sprite])
  return (
    <Box component="span" aria-hidden sx={{ width: size, height: size, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', color: 'rgba(220,230,245,0.42)' }}>
      {frame ? <FittedSpriteFrame frame={frame} size={size} /> : <CategoryIcon sx={{ fontSize: Math.min(20, size) }} />}
    </Box>
  )
}
