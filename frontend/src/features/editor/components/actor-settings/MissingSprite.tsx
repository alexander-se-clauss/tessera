import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternateOutlined'
import { Box, Button, Typography } from '@mui/material'
import { dialogPrimaryButtonSx } from '../dialogButtonStyles'

type MissingSpriteProps = {
  title: string
  /** Whether a sprite was chosen that does not exist any more. */
  hasLostSprite: boolean
  onImport: () => void
}

/** Replaces the settings of a player or an enemy while the project has no sprite, because all of them need one. */
export function MissingSprite({ title, hasLostSprite, onImport }: MissingSpriteProps) {
  return (
    <Box sx={{ minHeight: 292, px: 4, py: 3, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, textAlign: 'center' }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        <Typography sx={{ fontSize: 16, fontWeight: 600, color: 'rgba(240,245,255,0.92)' }}>{title}</Typography>
        <Typography sx={{ fontSize: 13, color: 'text.secondary', lineHeight: 1.5 }}>
          {hasLostSprite ? 'The configured sprite no longer exists. Import a new one to continue.' : 'Import a PNG with the frames of your character.'}
        </Typography>
      </Box>
      <Button variant="contained" startIcon={<AddPhotoAlternateIcon />} onClick={onImport} sx={dialogPrimaryButtonSx}>Import sprite</Button>
    </Box>
  )
}
