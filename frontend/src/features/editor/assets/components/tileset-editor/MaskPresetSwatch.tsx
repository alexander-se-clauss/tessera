import { Box } from '@mui/material'
import { customPreviewMask, presetCollisionMask, type MaskPreset } from '../collisionMask'

export function MaskPresetSwatch({ preset }: { preset: MaskPreset }) {
  const preview = preset === 'custom' ? customPreviewMask() : presetCollisionMask(preset)
  return (
    <Box
      sx={{
        width: 24,
        height: 24,
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gridTemplateRows: 'repeat(4, 1fr)',
        gap: '1px',
        flexShrink: 0,
      }}
    >
      {Array.from({ length: 16 }, (_, index) => {
        const x = (index % 4) * 4
        const y = Math.floor(index / 4) * 4
        const filled = preview.slice(y, y + 4).some((row) => row.slice(x, x + 4).some(Boolean))
        return (
          <Box
            key={index}
            sx={{
              borderRadius: '2px',
              background: filled ? 'rgba(232,75,74,0.78)' : preset === 'center' || preset === 'custom' ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.08)',
              border: filled ? '1px solid rgba(232,75,74,0.16)' : '1px solid transparent',
            }}
          />
        )
      })}
    </Box>
  )
}
