import { Box, Typography } from '@mui/material'
import { sectionLabelSx } from '../assetDialogStyles'
import { FittedSpriteFrame } from '../actor-settings/SpriteFrameCanvas'
import type { SpriteFrameSource } from '../actor-settings/types'

/** The frames that the player shows while walking. */
export function MovementPreviewStrip({ frames }: { frames: SpriteFrameSource[] }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography sx={sectionLabelSx}>Walking</Typography>
      <Box sx={{ display: 'flex', gap: 1 }}>
        {frames.map((frame, index) => (
          <Box key={index} sx={{ width: 56, height: 56, borderRadius: '10px', bgcolor: 'rgba(255,255,255,0.035)', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
            <FittedSpriteFrame frame={frame} size={56} />
          </Box>
        ))}
      </Box>
    </Box>
  )
}
