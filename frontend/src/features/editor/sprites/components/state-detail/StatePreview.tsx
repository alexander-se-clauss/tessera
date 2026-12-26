import { Box, IconButton, Tooltip, Typography } from '@mui/material'
import type { RefObject } from 'react'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import PauseIcon from '@mui/icons-material/Pause'

type Props = {
  previewCanvasRef: RefObject<HTMLCanvasElement | null>
  playing: boolean
  canPlayAnimation: boolean
  onToggle: () => void
}

export function StatePreview({ previewCanvasRef, playing, canPlayAnimation, onToggle }: Props) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography sx={{ fontSize: 11, fontWeight: 650, color: 'rgba(220,230,245,0.42)', letterSpacing: '0.1em', textTransform: 'uppercase', lineHeight: 1.35 }}>
        State preview
      </Typography>
      <Box
        sx={{
          position: 'relative',
          width: '100%',
          height: 130,
          overflow: 'hidden',
          flexShrink: 0,
          background: '#080c12',
          backgroundImage: `
            linear-gradient(45deg, #0d1118 25%, transparent 25%),
            linear-gradient(-45deg, #0d1118 25%, transparent 25%),
            linear-gradient(45deg, transparent 75%, #0d1118 75%),
            linear-gradient(-45deg, transparent 75%, #0d1118 75%)
          `,
          backgroundSize: '8px 8px',
          backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
          borderRadius: '16px',
          border: '1px solid rgba(255,255,255,0.05)',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <Tooltip title={canPlayAnimation ? 'Play animation' : 'Animation needs at least two frames'}>
          <IconButton
            size="small"
            onClick={onToggle}
            disabled={!canPlayAnimation}
            sx={{
              position: 'absolute',
              top: 8,
              right: 8,
              zIndex: 2,
              p: 0.375,
              color: playing ? '#79b8ff' : '#8b949e',
              '&:hover': { color: '#e6edf3', background: 'transparent' },
              '&.Mui-disabled': { color: 'rgba(139,148,158,0.35)' },
            }}
          >
            {playing ? <PauseIcon sx={{ fontSize: 16 }} /> : <PlayArrowIcon sx={{ fontSize: 16 }} />}
          </IconButton>
        </Tooltip>
        <canvas
          ref={previewCanvasRef}
          style={{
            display: 'block',
            imageRendering: 'pixelated',
            maxWidth: '100%',
            maxHeight: '100%',
          }}
        />
      </Box>
    </Box>
  )
}
