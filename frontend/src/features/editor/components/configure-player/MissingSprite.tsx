import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternateOutlined'
import { Box, Button, Typography } from '@mui/material'
import { dialogPrimaryButtonSx } from '../dialogButtonStyles'

/** Replaces the settings of the player while the project has no sprite, because all of them need one. */
export function MissingSprite({ hasLostSprite, onImport }: { hasLostSprite: boolean; onImport: () => void }) {
  return (
    <Box sx={{ minHeight: 292, px: 4, py: 3, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, textAlign: 'center' }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        <Typography sx={{ fontSize: 16, fontWeight: 600, color: 'rgba(240,245,255,0.92)' }}>The player needs a sprite</Typography>
        <Typography sx={{ fontSize: 13, color: 'text.secondary', lineHeight: 1.5 }}>
          {hasLostSprite ? 'The configured sprite no longer exists. Import a new one to continue.' : 'Import a PNG with the frames of your character.'}
        </Typography>
      </Box>
      <Button variant="contained" startIcon={<AddPhotoAlternateIcon />} onClick={onImport} sx={dialogPrimaryButtonSx}>Import sprite</Button>
    </Box>
  )
}
