import { Box, IconButton, Tooltip, Typography } from '@mui/material'
import type { MouseEventHandler, ReactNode, Ref } from 'react'
import { sectionLabelSx } from '../action/actionStyles'
import { PREVIEW_HEIGHT } from './inspectorStyles'

type PreviewAreaProps = {
  children: ReactNode
  /** Buttons in the upper right corner. */
  controls?: ReactNode
  height?: number
  areaRef?: Ref<HTMLDivElement>
  cursor?: string
  onMouseDown?: MouseEventHandler
  'data-testid'?: string
}

/** The checkerboard that shows a state or a step of an action. */
export function PreviewArea({ children, controls, height = PREVIEW_HEIGHT, areaRef, cursor, onMouseDown, ...rest }: PreviewAreaProps) {
  return (
    <Box
      {...rest}
      ref={areaRef}
      onMouseDown={onMouseDown}
      onContextMenu={(event) => event.preventDefault()}
      sx={{
        position: 'relative', height, overflow: 'hidden', flexShrink: 0, userSelect: 'none', cursor,
        display: 'grid', placeItems: 'center',
        borderRadius: '16px',
        backgroundColor: '#080c12',
        backgroundImage: `
          linear-gradient(45deg, #0d1118 25%, transparent 25%),
          linear-gradient(-45deg, #0d1118 25%, transparent 25%),
          linear-gradient(45deg, transparent 75%, #0d1118 75%),
          linear-gradient(-45deg, transparent 75%, #0d1118 75%)
        `,
        backgroundSize: '8px 8px',
        backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
      }}
    >
      {children}
      <Typography sx={{ ...sectionLabelSx, position: 'absolute', top: 12, left: 12, pointerEvents: 'none' }}>Preview</Typography>
      {/* A click on a button does not move the picture. */}
      <Box onMouseDown={(event) => event.stopPropagation()} sx={{ position: 'absolute', top: 8, right: 8, display: 'flex', cursor: 'default' }}>
        {controls}
      </Box>
    </Box>
  )
}

export function PreviewButton({ label, hint = label, disabled, onClick, children }: {
  label: string
  /** Text of the tooltip, if it differs from the name. */
  hint?: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip title={hint} describeChild={hint !== label}>
      <span>
        <IconButton
          size="small" aria-label={label} disabled={disabled} onClick={onClick}
          sx={{ p: 0.5, color: '#8b949e', '&:hover': { color: '#e6edf3', background: 'transparent' }, '&.Mui-disabled': { color: 'rgba(139,148,158,0.35)' } }}
        >
          {children}
        </IconButton>
      </span>
    </Tooltip>
  )
}
