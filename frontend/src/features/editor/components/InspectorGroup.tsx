import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { Box, ButtonBase } from '@mui/material'
import { type ReactNode, useId } from 'react'
import { sectionLabelSx } from './assetDialogStyles'
import { ProblemMark, type Problem } from './ProblemMark'

type InspectorGroupProps = {
  title: string
  /** Shown while the group is closed, such as "8 × 6 px". */
  summary?: string
  /** Marked while the group is closed. The open group shows it at the field. */
  problem?: Problem | null
  isOpen: boolean
  onToggle: () => void
  /** Small buttons at the right end of the header. */
  actions?: ReactNode
  children: ReactNode
}

/** Related settings of an inspector that can be closed. See "Inspector Groups" in design_system.md. */
export function InspectorGroup({ title, summary, problem, isOpen, onToggle, actions, children }: InspectorGroupProps) {
  const contentId = useId()
  return (
    <Box role="group" aria-label={title} sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flexShrink: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
        <ButtonBase
          aria-expanded={isOpen} aria-controls={isOpen ? contentId : undefined} onClick={onToggle}
          sx={{
            flex: 1, minWidth: 0, height: 32, ml: -0.5, px: 0.5, gap: 0.5, justifyContent: 'flex-start', borderRadius: '8px',
            '&:hover': { background: 'rgba(255,255,255,0.04)' },
            '&.Mui-focusVisible': { outline: '2px solid #5d9eff', outlineOffset: '-2px' },
          }}
        >
          <ExpandMoreIcon sx={{ fontSize: 16, color: 'rgba(220,230,245,0.42)', transform: isOpen ? undefined : 'rotate(-90deg)' }} />
          <Box component="span" sx={{ ...sectionLabelSx, flexShrink: 0 }}>{title}</Box>
          {!isOpen && summary && (
            <Box component="span" sx={{ ml: 'auto', pl: 1, fontSize: 12, color: 'rgba(220,230,245,0.72)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary}</Box>
          )}
          {!isOpen && problem && <Box component="span" sx={{ display: 'flex', ml: summary ? 0.5 : 'auto' }}><ProblemMark problem={problem} /></Box>}
        </ButtonBase>
        {actions}
      </Box>
      {isOpen && <Box id={contentId} sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>{children}</Box>}
    </Box>
  )
}
