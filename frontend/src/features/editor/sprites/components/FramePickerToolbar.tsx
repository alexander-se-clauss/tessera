import { Box, Tooltip } from '@mui/material'
import PanToolIcon from '@mui/icons-material/PanTool'
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank'
import GridOnIcon from '@mui/icons-material/GridOn'
import HighlightAltIcon from '@mui/icons-material/HighlightAlt'
import InvertColorsIcon from '@mui/icons-material/InvertColors'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import FitScreenIcon from '@mui/icons-material/FitScreen'
import type { ReactNode } from 'react'
import type { SelectionMode } from '../hooks/useFrameSelection'
import {
  EditorToolbar,
  EditorToolbarButton,
  EditorToolbarLabel,
  EditorToolbarSeparator,
} from '../../components/EditorToolbar'

type Props = {
  selectionMode: SelectionMode
  onSetSelectionMode: (mode: SelectionMode) => void
  canRemoveColor: boolean
  /** Shows the grid as well. */
  isSnapping: boolean
  onChangeSnapping: (isSnapping: boolean) => void
  zoom: number
  updateZoom: (zoom: number) => void
  fitToView: () => void
}

export function FramePickerToolbar({
  selectionMode, onSetSelectionMode, canRemoveColor, isSnapping, onChangeSnapping, zoom, updateZoom, fitToView,
}: Props) {
  return (
    <EditorToolbar sx={{ alignSelf: 'center' }}>
      <Box sx={{ display: 'flex', gap: 1.25 }}>
        {([
          ['pan', <PanToolIcon />, 'Pan'],
          ['single', <CheckBoxOutlineBlankIcon />, 'Single frame'],
          ['drag', <HighlightAltIcon />, 'Drag region'],
          ['eyedropper', <InvertColorsIcon />, 'Remove color'],
        ] as Array<[SelectionMode, ReactNode, string]>).filter(([mode]) => canRemoveColor || mode !== 'eyedropper').map(([mode, icon, title]) => (
          <Tooltip key={String(mode)} title={title} placement="bottom">
            <Box sx={{ display: 'inline-flex' }}>
              <EditorToolbarButton icon={icon} label={title} active={selectionMode === mode} onClick={() => onSetSelectionMode(mode)} />
            </Box>
          </Tooltip>
        ))}
      </Box>

      <EditorToolbarSeparator />

      <Box sx={{ display: 'flex' }}>
        <Tooltip title="Snap to grid" placement="bottom">
          <Box sx={{ display: 'inline-flex' }}>
            <EditorToolbarButton icon={<GridOnIcon />} label="Snap to grid" active={isSnapping} onClick={() => onChangeSnapping(!isSnapping)} />
          </Box>
        </Tooltip>
      </Box>

      <EditorToolbarSeparator />

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
        <Tooltip title="Zoom out">
          <Box sx={{ display: 'inline-flex' }}>
            <EditorToolbarButton icon={<RemoveIcon />} label="Zoom out" onClick={() => updateZoom(zoom - 0.25)} />
          </Box>
        </Tooltip>
        <EditorToolbarLabel text={`${Math.round(zoom * 100)}%`} width={72} />
        <Tooltip title="Zoom in">
          <Box sx={{ display: 'inline-flex' }}>
            <EditorToolbarButton icon={<AddIcon />} label="Zoom in" onClick={() => updateZoom(zoom + 0.25)} />
          </Box>
        </Tooltip>
        <Tooltip title="Fit to view">
          <Box sx={{ display: 'inline-flex' }}>
            <EditorToolbarButton icon={<FitScreenIcon />} label="Fit to view" onClick={fitToView} />
          </Box>
        </Tooltip>
      </Box>
    </EditorToolbar>
  )
}
