import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { Box, ButtonBase, Typography } from '@mui/material'
import type { ReactNode } from 'react'

type TreeRowProps = {
  label: ReactNode
  icon?: ReactNode
  /** Small texts and marks at the right end of the row. A click on them is a click on the row. */
  trailing?: ReactNode
  /** Buttons after the row, with their own click. */
  actions?: ReactNode
  /** A group stands out from its rows. A plain header only names the rows below. */
  look?: 'row' | 'group' | 'plain'
  /** Missing for a row that only leads to another one. */
  isSelected?: boolean
  /** Missing for a row without anything below. */
  isOpen?: boolean
  onToggle?: () => void
  /** The name of the arrow, such as "Collapse Overworld". */
  toggleLabel?: string
  /** Without it, the whole row opens and closes what is below. */
  onSelect?: () => void
  /** Shows a long label in several lines instead of cutting it. */
  wraps?: boolean
}

/** A row of a tree. The view keeps what is open and selected. See "Sidebar Tree" in design_system.md. */
export function TreeRow({ label, icon, trailing, actions, look = 'row', isSelected, isOpen, onToggle, toggleLabel, onSelect, wraps = false }: TreeRowProps) {
  const isHeader = look !== 'row'
  const arrow = isOpen !== undefined && <ChevronRightIcon sx={{ fontSize: 14, color: '#667383', transform: isOpen ? 'rotate(90deg)' : 'none' }} />
  const hasOwnArrow = Boolean(arrow && onSelect)
  return (
    <Box data-tree-row sx={rowSx(look, isSelected === true)}>
      {hasOwnArrow && (
        <ButtonBase aria-expanded={isOpen} aria-label={toggleLabel} onClick={onToggle} sx={{ ...focusSx, width: 28, flexShrink: 0 }}>{arrow}</ButtonBase>
      )}
      <ButtonBase
        aria-pressed={isSelected} aria-expanded={hasOwnArrow ? undefined : isOpen} onClick={onSelect ?? onToggle}
        sx={{ ...focusSx, flex: 1, minWidth: 0, justifyContent: 'flex-start', textAlign: 'left', gap: 0.75, py: 0.75, pl: hasOwnArrow ? 0 : 1, pr: 1 }}
      >
        {!hasOwnArrow && arrow}
        {icon}
        <Typography
          component="span" variant="body2" noWrap={!wraps}
          sx={{ flex: 1, minWidth: 0, fontWeight: isHeader ? 600 : 400, ...(look === 'plain' && { color: '#8f9baa' }), ...(wraps && { overflowWrap: 'anywhere' }) }}
        >
          {label}
        </Typography>
        {trailing}
      </ButtonBase>
      {actions}
    </Box>
  )
}

/** What is below a row, inset along a line that starts at its arrow. Deep levels stop moving to the right, to keep room for the text. */
export function TreeBranch({ level = 1, children }: { level?: number; children: ReactNode }) {
  if (level === 0) return <Box>{children}</Box>
  return <Box data-tree-branch sx={{ ml: Math.min(level, 4) + 1, pl: 1.25, borderLeft: '1px solid rgba(255,255,255,0.09)' }}>{children}</Box>
}

const focusSx = { borderRadius: '6px', '&.Mui-focusVisible': { outline: '2px solid #5d9eff', outlineOffset: '-2px' } }

const BACKGROUNDS = { row: ['rgba(255,255,255,0.025)', 'rgba(255,255,255,0.045)'], group: ['rgba(255,255,255,0.055)', 'rgba(255,255,255,0.08)'], plain: ['transparent', 'rgba(255,255,255,0.045)'] }

/** "Sidebar Rows" in design_system.md */
function rowSx(look: 'row' | 'group' | 'plain', isSelected: boolean) {
  const [background, hovered] = BACKGROUNDS[look]
  return {
    display: 'flex',
    mt: 0.5,
    borderRadius: '6px',
    color: isSelected || look === 'group' ? 'text.primary' : 'text.secondary',
    background: isSelected ? 'linear-gradient(90deg, rgba(93,158,255,0.20), rgba(93,158,255,0.08))' : background,
    border: `1px solid ${isSelected ? 'rgba(93,158,255,0.28)' : look === 'plain' ? 'transparent' : 'rgba(255,255,255,0.035)'}`,
    ...(!isSelected && { '&:hover': { background: hovered } }),
  }
}
