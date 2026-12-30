import type { ReactNode } from 'react'
import { Accordion, AccordionDetails, AccordionSummary, Box, Typography } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'

type InspectorAccordionProps = {
  label: string
  children: ReactNode
  defaultExpanded?: boolean
  endIcon?: ReactNode
}

const headerSx = { fontSize: 11, fontWeight: 700, color: '#9aa6b5', letterSpacing: '0.08em', textTransform: 'uppercase' } as const

/** One line in place of a section that has nothing to open. The hint tells how to get its content. */
export function InspectorHeader({ label, hint }: { label: string; hint?: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 1, px: 2.5, py: 0.75, minHeight: 42 }}>
      <Typography sx={headerSx}>{label}</Typography>
      {hint && <Typography sx={{ fontSize: 11, color: '#667383' }}>{hint}</Typography>}
    </Box>
  )
}

export function InspectorAccordion({
  label,
  children,
  defaultExpanded = false,
  endIcon,
}: InspectorAccordionProps) {
  return (
    <Accordion
      defaultExpanded={defaultExpanded}
      disableGutters
      sx={{
        mx: 0,
        my: 0,
        color: 'inherit',
        background: 'transparent',
        border: 'none',
        borderRadius: '0 !important',
        boxShadow: 'none',
        '&::before': { display: 'none' },
      }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon sx={{ fontSize: 16, color: '#8f9baa' }} />}
        sx={{
          minHeight: 42,
          px: 2.5,
          '&.Mui-expanded': { minHeight: 42 },
          '& .MuiAccordionSummary-content': {
            my: 0.6,
            alignItems: 'center',
            justifyContent: 'space-between',
          },
        }}
      >
        <Typography sx={headerSx}>{label}</Typography>
        {endIcon}
      </AccordionSummary>
      <AccordionDetails sx={{ px: 2.5, pt: 0.25, pb: 2 }}>
        {children}
      </AccordionDetails>
    </Accordion>
  )
}
