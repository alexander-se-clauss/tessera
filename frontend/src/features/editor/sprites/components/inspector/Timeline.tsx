import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import { Box, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { sectionLabelSx } from '../action/actionStyles'
import { selectedFrameSx, timelineItemSx } from './timelineStyles'

type TimelineProps = {
  /** What is played: "animation" or "action". */
  subject: string
  /** What an item is called: "frame" or "step". */
  itemName: string
  items: Array<{ key: string | number; content: ReactNode }>
  selectedIndex: number
  isPlaying: boolean
  onTogglePlay: () => void
  onSelect: (index: number) => void
  /** Deletes the selected item. */
  onRemove?: () => void
  onAdd?: () => void
  addHint?: string
}

const itemSx = {
  ...timelineItemSx,
  overflow: 'hidden',
  color: '#8b949e',
  '&:hover': { background: 'rgba(255,255,255,0.07)', color: '#c9d1d9' },
  '&.Mui-disabled': { color: 'rgba(139,148,158,0.35)' },
  '&.Mui-focusVisible': { outline: '2px solid #5d9eff', outlineOffset: '1px' },
}
const captionSx = { '@media (max-height: 800px)': { display: 'none' }, fontSize: 12, lineHeight: 1.3, color: '#6a737d', textAlign: 'center' }

/** The frames of a state or the steps of an action, in one row. */
export function Timeline({ subject, itemName, items, selectedIndex, isPlaying, onTogglePlay, onSelect, onRemove, onAdd, addHint }: TimelineProps) {
  const label = (index: number) => `${itemName[0].toUpperCase()}${itemName.slice(1)} ${index + 1}`
  const playLabel = `${isPlaying ? 'Pause' : 'Play'} ${subject}`
  const removeLabel = `Delete ${itemName}`

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flexShrink: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 24 }}>
        <Typography sx={sectionLabelSx}>Animation</Typography>
        {onRemove && (
          <Tooltip title={removeLabel}>
            <IconButton size="small" aria-label={removeLabel} onClick={onRemove} sx={{ p: 0.5, color: 'text.secondary', '&:hover': { color: 'error.light' } }}>
              <DeleteIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        )}
      </Box>
      {/* The space around the items is for the glow of the selected one. */}
      <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', p: 0.5, scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.12) transparent' }}>
        <Box sx={{ flexShrink: 0 }}>
          <Tooltip title={items.length > 1 ? playLabel : `Needs at least two ${itemName}s`}>
            <span>
              <ButtonBase aria-label={playLabel} disabled={items.length < 2} onClick={onTogglePlay} sx={itemSx}>
                {isPlaying ? <PauseIcon sx={{ fontSize: 18 }} /> : <PlayArrowIcon sx={{ fontSize: 18 }} />}
              </ButtonBase>
            </span>
          </Tooltip>
          <Typography sx={captionSx}>Play</Typography>
        </Box>
        {items.map(({ key, content }, index) => {
          const isSelected = index === selectedIndex
          return (
            <Box key={key} sx={{ flexShrink: 0 }}>
              <ButtonBase
                aria-label={label(index)} title={label(index)} aria-pressed={isSelected} onClick={() => onSelect(index)}
                sx={{ ...itemSx, ...(isSelected && { ...selectedFrameSx, '&:hover': { background: 'rgba(93,158,255,0.14)' } }) }}
              >
                {content}
              </ButtonBase>
              <Typography sx={{ ...captionSx, ...(isSelected && { color: '#5d9eff' }) }}>{index + 1}</Typography>
            </Box>
          )
        })}
        {onAdd && (
          <Box sx={{ flexShrink: 0 }}>
            <Tooltip title={addHint}>
              <ButtonBase aria-label={`Add ${itemName}`} onClick={onAdd} sx={itemSx}><AddIcon sx={{ fontSize: 18 }} /></ButtonBase>
            </Tooltip>
            <Typography sx={captionSx}>Add</Typography>
          </Box>
        )}
      </Box>
    </Box>
  )
}
