import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { InlineIcon } from '../components/IconLabel'
import { WarpIcon } from '../components/WarpIcon'
import { settingGridSx, settingLabelSx } from '../sprites/components/action/actionStyles'

/** Icon, name and place of a warp or of a return route. */
export function WarpIdentity({ name, text }: { name: string; text: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
      <Box sx={{ width: 40, height: 40, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '10px', background: 'rgba(255,255,255,0.035)', color: 'rgba(220,230,245,0.72)' }}>
        <WarpIcon sx={{ fontSize: 24 }} />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 600, color: 'rgba(240,245,255,0.92)', overflowWrap: 'anywhere' }}>{name}</Typography>
        <Typography sx={{ fontSize: 12, color: 'rgba(220,230,245,0.45)' }}>{text}</Typography>
      </Box>
    </Box>
  )
}

/** A value that cannot be changed here, with its label on the left like the settings. */
export function InfoRow({ label, icon, value, detail }: { label: string; icon?: ReactNode; value: string; detail?: string }) {
  return (
    <Box sx={{ ...settingGridSx(), alignItems: 'start', py: 0.5 }}>
      <Typography sx={{ ...settingLabelSx, lineHeight: '20px' }}>{label}</Typography>
      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <Typography sx={{ fontSize: 13, lineHeight: '20px', color: 'rgba(240,245,255,0.92)' }}>{icon && <InlineIcon>{icon}</InlineIcon>}{value}</Typography>
        {detail && <Typography sx={{ fontSize: 12, lineHeight: '16px', color: 'rgba(220,230,245,0.45)' }}>{detail}</Typography>}
      </Box>
    </Box>
  )
}
