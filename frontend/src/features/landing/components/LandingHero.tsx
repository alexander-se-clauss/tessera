import { Box, Typography } from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { TileMapPreview } from './TileMapPreview'
import { primaryActionSx, secondaryActionSx } from '../../../app/pageStyles'
import { editorTokens as tok } from '../../../app/theme'

const chipSx = {
  background: tok.background.soft,
  border: tok.border.strong,
  borderRadius: '20px',
  padding: '3px 11px',
  fontSize: '12px',
  color: tok.text.muted,
  display: 'inline-block',
}

export function LandingHero() {
  const navigate = useNavigate()

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
        minHeight: '480px',
      }}
    >
      <Box
        sx={{
          padding: '52px 36px 40px 36px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
        }}
      >
        <Typography sx={{ fontSize: '12px', color: tok.accent.main, letterSpacing: '0.16em' }}>
          TILE GAME EDITOR
        </Typography>

        <Typography
          component="h1"
          sx={{
            fontSize: '42px',
            fontWeight: 600,
            lineHeight: 1.08,
            letterSpacing: '-0.025em',
            color: tok.text.primary,
            margin: 0,
          }}
        >
          Build worlds.
          <br />
          <Box component="span" sx={{ color: tok.accent.main }}>Play</Box> them.
        </Typography>

        <Typography
          sx={{
            fontSize: '14px',
            color: tok.text.muted,
            lineHeight: 1.75,
            maxWidth: '420px',
          }}
        >
          A browser-based editor for 2D tile games. Import your tiles, paint maps, place objects and
          events, and try the result in the built-in preview.
        </Typography>

        <Box sx={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <Box
            component="button"
            type="button"
            onClick={() => navigate('/register')}
            sx={primaryActionSx}
          >
            Open editor →
          </Box>
          <Box
            component="button"
            type="button"
            onClick={() => navigate('/login')}
            sx={secondaryActionSx}
          >
            Sign in
          </Box>
        </Box>

        <Box sx={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <Box component="span" sx={chipSx}>Projects</Box>
          <Box component="span" sx={chipSx}>Layered maps</Box>
          <Box component="span" sx={chipSx}>Tilesets</Box>
          <Box component="span" sx={chipSx}>Event system</Box>
          <Box component="span" sx={chipSx}>Game preview</Box>
        </Box>
      </Box>

      <Box
        sx={{
          padding: '32px 40px 32px 16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          minHeight: '480px',
        }}
      >
        <TileMapPreview />
      </Box>
    </Box>
  )
}
