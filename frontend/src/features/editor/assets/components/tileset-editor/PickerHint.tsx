import { Box, Button, Typography } from '@mui/material'
import { miniActionSx } from '../../../components/miniActionSx'

type PickerHintProps = {
  /** What the next click is used for, or null if nothing is picked. */
  kind: 'frame' | 'state' | null
  /** Whether a click on the source image works as well. */
  hasSourceImage: boolean
  onCancel: () => void
}

/**
 * What to click while a frame or a state sprite is picked. It is in the free space of the dialog header and outside of
 * its layout, so that the tiles stay where they are.
 */
export function PickerHint({ kind, hasSourceImage, onCancel }: PickerHintProps) {
  return (
    // Always there, because screen readers only announce changes of a known region.
    <Box role="status" sx={{ position: { md: 'relative' }, flex: 1, minWidth: 0, alignSelf: 'stretch' }}>
      {kind && (
        <Box sx={hintBoxSx}>
          <Typography sx={{ fontSize: 12, lineHeight: '15px', letterSpacing: 0, color: '#5d9eff' }}>
            Click {hasSourceImage && 'the image or '}a tile of any group {kind === 'frame' ? 'to add it as a frame.' : 'to use it for the state.'}
          </Typography>
          <Button onClick={onCancel} sx={{ ...miniActionSx, flexShrink: 0 }}>Cancel (Esc)</Button>
        </Box>
      )}
    </Box>
  )
}

const hintBoxSx = {
  position: 'absolute',
  top: { xs: 16, md: '50%' },
  transform: { md: 'translateY(-50%)' },
  height: 34,
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  gap: 1.5,
  pl: 1.5,
  pr: '2px',
  borderRadius: '10px',
  // A narrow header has no free space, so the hint covers its controls instead.
  left: { xs: 24, md: 'auto' },
  right: { xs: 56, md: 8 },
  justifyContent: 'space-between',
  maxWidth: { md: 'calc(100% - 16px)' },
  zIndex: 1,
  bgcolor: '#17263a',
}
