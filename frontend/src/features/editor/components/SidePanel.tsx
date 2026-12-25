import KeyboardDoubleArrowLeftIcon from '@mui/icons-material/KeyboardDoubleArrowLeft'
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight'
import { Box, ButtonBase } from '@mui/material'
import type { ReactNode } from 'react'
import { editorTokens as tok } from '../../../app/theme'
import type { PanelSide } from '../hooks/useCollapsedPanels'

const PANEL_WIDTH = 280
const COLLAPSED_WIDTH = 40

type SidePanelProps = {
  side: PanelSide
  /** Part of the button text, e.g. "maps" for "Hide maps". */
  name: string
  collapsed: boolean
  onToggle: () => void
  children: ReactNode
}

/** A panel beside the canvas. While it is collapsed, its content is hidden but stays mounted, so that no input is lost. */
export function SidePanel({ side, name, collapsed, onToggle, children }: SidePanelProps) {
  const pointsLeft = (side === 'left') !== collapsed
  return (
    <Box sx={{ width: collapsed ? COLLAPSED_WIDTH : PANEL_WIDTH, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <ButtonBase
        onClick={onToggle}
        sx={{
          alignSelf: side === 'left' ? 'flex-end' : 'flex-start',
          flexShrink: 0,
          gap: 0.5,
          m: 0.5,
          borderRadius: '8px',
          fontSize: 12,
          color: tok.text.muted,
          ...(collapsed ? { flexDirection: 'column', width: 32, py: 1 } : { flexDirection: side === 'left' ? 'row' : 'row-reverse', height: 28, px: 1 }),
          '&:hover': { background: tok.background.hover, color: tok.text.primary },
          '&.Mui-focusVisible': { outline: `2px solid ${tok.accent.main}` },
        }}
      >
        <Box component="span" sx={collapsed ? { order: 1, writingMode: 'vertical-rl' } : undefined}>{`${collapsed ? 'Show' : 'Hide'} ${name}`}</Box>
        {pointsLeft ? <KeyboardDoubleArrowLeftIcon sx={{ fontSize: 16 }} /> : <KeyboardDoubleArrowRightIcon sx={{ fontSize: 16 }} />}
      </ButtonBase>
      <Box sx={{ flex: 1, minHeight: 0, display: collapsed ? 'none' : 'flex', flexDirection: 'column' }}>{children}</Box>
    </Box>
  )
}
