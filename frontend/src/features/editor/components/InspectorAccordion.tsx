import type { ReactNode } from 'react'
import { Accordion, AccordionDetails, AccordionSummary, Typography } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'

type InspectorAccordionProps = {
  label: string
  children: ReactNode
  defaultExpanded?: boolean
  endIcon?: ReactNode
}

const headerSx = { fontSize: 11, fontWeight: 700, color: '#9aa6b5', letterSpacing: '0.08em', textTransform: 'uppercase' } as const

/** Looks like a closed section, for one that has nothing to open. */
export function InspectorHeader({ label }: { label: string }) {
  return <Typography sx={{ ...headerSx, px: 2.5, lineHeight: '42px' }}>{label}</Typography>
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
