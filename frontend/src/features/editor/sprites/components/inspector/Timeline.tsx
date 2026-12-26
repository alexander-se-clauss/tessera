import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import { Box, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { sectionLabelSx } from '../action/actionStyles'
import { selectedFrameSx, timelineItemSx } from './timelineStyles'

type TimelineProps = {
  title?: string
  /** What is played: "animation", "action" or "sequence". */
  subject: string
  /** What an item is called: "frame", "step" or "entry". */
  itemName: string
  items: Array<{ key: string | number; content: ReactNode; /** By default, the name and the number. */ label?: string }>
  selectedIndex: number
  isPlaying: boolean
  /** By default, with at least two items. */
  canPlay?: boolean
  /** Tells why it cannot be played. */
  playHint?: string
  onTogglePlay: () => void
  onSelect: (index: number) => void
  /** Deletes the selected item. */
  onRemove?: () => void
  onAdd?: () => void
  addHint?: string
  /** Small buttons at the right end of the header. */
  headerActions?: ReactNode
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

/** The frames of a state, the steps of an action or the entries of a sequence, in one row. */
export function Timeline({
  title = 'Animation', subject, itemName, items, selectedIndex, isPlaying, canPlay = items.length > 1, playHint = `Needs at least two ${itemName}s`,
  onTogglePlay, onSelect, onRemove, onAdd, addHint, headerActions,
}: TimelineProps) {
  const label = (index: number) => items[index].label ?? `${itemName[0].toUpperCase()}${itemName.slice(1)} ${index + 1}`
  const playLabel = `${isPlaying ? 'Pause' : 'Play'} ${subject}`
  const removeLabel = `Delete ${itemName}`

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flexShrink: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 24 }}>
        <Typography sx={{ ...sectionLabelSx, mr: 'auto' }}>{title}</Typography>
        {headerActions}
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
          <Tooltip title={canPlay ? playLabel : playHint}>
            <span>
              <ButtonBase aria-label={playLabel} disabled={!canPlay} onClick={onTogglePlay} sx={itemSx}>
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
