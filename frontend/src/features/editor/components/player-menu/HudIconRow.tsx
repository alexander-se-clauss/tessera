import { Box, Button, Typography } from '@mui/material'
import type { HudIconName } from '../../model/hudSettings'
import { drawHudIcon, HUD_ICONS, type HudIconImages } from '../../preview/engine/hudIcons'
import { PIXEL_COLORS } from '../../preview/engine/pixelArt'
import { rowSx } from '../configure-player/rowStyles'
import { dialogCancelButtonSx } from '../dialogButtonStyles'
import { PixelCanvas } from './PixelCanvas'

const SCALE = 4

type HudIconRowProps = {
  name: HudIconName
  label: string
  images: HudIconImages
  isCustom: boolean
  /** Null if the sprite does not exist (any more). */
  spriteName: string | null
  areSpritesLoaded: boolean
  canChoose: boolean
  onChoose: () => void
  onRestore: () => void
}

/** One icon of the HUD, with its origin and the actions to change it. */
export function HudIconRow({ name, label, images, isCustom, spriteName, areSpritesLoaded, canChoose, onChoose, onRestore }: HudIconRowProps) {
  const { width, height } = HUD_ICONS[name]
  const isMissing = isCustom && spriteName === null && areSpritesLoaded
  return (
    <Box component="li" sx={{ ...rowSx(false), minHeight: 56 }}>
      <Box sx={{ width: 40, height: 40, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '8px', bgcolor: PIXEL_COLORS.paper }}>
        <PixelCanvas width={width} height={height} draw={(ctx) => drawHudIcon(ctx, name, 0, 0, images)} sx={{ width: width * SCALE, height: height * SCALE }} />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: 14 }}>{label}</Typography>
        <Typography noWrap={!isMissing} sx={{ fontSize: 12, color: isMissing ? 'warning.main' : 'text.secondary' }}>
          {isMissing ? 'Its sprite was deleted' : isCustom ? spriteName : 'Built-in'}
        </Typography>
      </Box>
      {isCustom && <Button aria-label={`Restore ${label}`} onClick={onRestore} sx={{ ...dialogCancelButtonSx, minWidth: 0, px: 1 }}>Restore</Button>}
      <Button aria-label={`Choose ${label}`} disabled={!canChoose} onClick={onChoose} sx={{ minWidth: 0, px: 1 }}>Choose…</Button>
    </Box>
  )
}
