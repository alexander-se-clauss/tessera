import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { InlineIcon } from '../components/IconLabel'
import { WarpIcon } from '../components/WarpIcon'
import { settingGridSx, settingLabelSx } from '../sprites/components/action/actionStyles'

/** Icon and name of a warp or of a return route. The position is null while the map shows it. */
export function WarpIdentity({ name, position }: { name: string; position: string | null }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
      <Box sx={{ width: 40, height: 40, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '10px', background: 'rgba(255,255,255,0.035)', color: 'rgba(220,230,245,0.72)' }}>
        <WarpIcon sx={{ fontSize: 24 }} />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 600, color: 'rgba(240,245,255,0.92)', overflowWrap: 'anywhere' }}>{name}</Typography>
        {position && <Typography sx={{ fontSize: 12, color: 'rgba(220,230,245,0.45)' }}>{position}</Typography>}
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
