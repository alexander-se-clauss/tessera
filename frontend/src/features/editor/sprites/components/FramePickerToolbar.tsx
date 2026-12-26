import { Box, Tooltip } from '@mui/material'
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank'
import HighlightAltIcon from '@mui/icons-material/HighlightAlt'
import InvertColorsIcon from '@mui/icons-material/InvertColors'
import type { SelectionMode } from '../hooks/useFrameSelection'
import { EditorToolbarButton } from '../../components/EditorToolbar'

type Props = {
  selectionMode: SelectionMode
  onSetSelectionMode: (mode: SelectionMode) => void
  canRemoveColor: boolean
}

const tools = [
  ['single', CheckBoxOutlineBlankIcon, 'Single frame'],
  ['drag', HighlightAltIcon, 'Drag region'],
  ['eyedropper', InvertColorsIcon, 'Remove color'],
] as const

export function FramePickerToolbar({ selectionMode, onSetSelectionMode, canRemoveColor }: Props) {
  return tools.map(([mode, Icon, title]) => mode === 'eyedropper' && !canRemoveColor ? null : (
    <Tooltip key={mode} title={title}>
      <Box sx={{ display: 'inline-flex' }}>
        <EditorToolbarButton icon={<Icon />} label={title} active={selectionMode === mode} onClick={() => onSetSelectionMode(mode)} />
      </Box>
    </Tooltip>
  ))
}
