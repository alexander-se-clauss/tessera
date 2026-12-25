import { Box, Typography } from '@mui/material'
import LayersIcon from '@mui/icons-material/Layers'
import { editorTokens as tok } from '../../../app/theme'
import TableChartIcon from '@mui/icons-material/TableChart'
import BoltIcon from '@mui/icons-material/Bolt'

export function LandingFeatures() {
  return (
    <Box
      component="section"
      id="features"
      aria-label="Features"
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
        gap: '32px',
        padding: '32px 36px 48px',
      }}
    >
      <Box>
        <LayersIcon sx={{ fontSize: '20px', color: tok.accent.main, display: 'block', mb: '10px' }} />
        <Typography sx={{ fontSize: '14px', fontWeight: 600, color: tok.text.primary, mb: '6px' }}>
          Layered editing
        </Typography>
        <Typography sx={{ fontSize: '13px', color: tok.text.muted, lineHeight: 1.65 }}>
          Paint the background, place objects and events, and mark solid cells. Each has its own tab.
        </Typography>
      </Box>

      <Box>
        <TableChartIcon sx={{ fontSize: '20px', color: tok.accent.main, display: 'block', mb: '10px' }} />
        <Typography sx={{ fontSize: '14px', fontWeight: 600, color: tok.text.primary, mb: '6px' }}>
          Tilesets from your images
        </Typography>
        <Typography sx={{ fontSize: '13px', color: tok.text.muted, lineHeight: 1.65 }}>
          Choose an image, select the regions you need and sort them into groups. Edit pixels, collision
          and animation of each tile.
        </Typography>
      </Box>

      <Box>
        <BoltIcon sx={{ fontSize: '20px', color: tok.accent.main, display: 'block', mb: '10px' }} />
        <Typography sx={{ fontSize: '14px', fontWeight: 600, color: tok.text.primary, mb: '6px' }}>
          Event system
        </Typography>
        <Typography sx={{ fontSize: '13px', color: tok.text.muted, lineHeight: 1.65 }}>
          Place NPCs, warps, doors, triggers and items on the map.
        </Typography>
      </Box>
    </Box>
  )
}
