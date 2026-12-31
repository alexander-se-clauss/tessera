import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import { Box, IconButton, Popover, Typography } from '@mui/material'
import { type ReactNode, useId, useState } from 'react'

type Props = { label: string; detail?: string; children: ReactNode }

/** Keep the control mounted when its explanation changes or no longer applies. */
export function PlacementHelp({ label, detail, children }: Props) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const id = useId()
  const name = `About ${label}`
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Box sx={{ minWidth: 0, flex: 1 }}>{children}</Box>
      {detail && (
        <>
          <IconButton
            disableRipple size="small"
            sx={{ color: 'text.secondary', '&.Mui-focusVisible': { outline: '2px solid #5d9eff' } }}
            aria-label={name} aria-haspopup="dialog" aria-expanded={!!anchor}
            aria-controls={anchor ? id : undefined} onClick={(event) => setAnchor(event.currentTarget)}
          >
            <InfoOutlinedIcon fontSize="small" />
          </IconButton>
          <Popover
            open={!!anchor} anchorEl={anchor} onClose={() => setAnchor(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            slotProps={{ paper: {
              id, role: 'dialog', 'aria-label': name, 'aria-describedby': `${id}-detail`,
              sx: { p: 2, maxWidth: 280, overflowWrap: 'anywhere', backdropFilter: 'blur(14px)' },
            } }}
          >
            <Typography id={`${id}-detail`} sx={{ fontSize: 13 }}>{detail}</Typography>
          </Popover>
        </>
      )}
    </Box>
  )
}
