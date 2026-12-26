import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import { Box, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material'
import type { ResolvedVisualStep } from '../../../model/spriteActions'
import { ACTION_LIMITS } from '../../model/actionDraft'
import { StepperField } from '../state-detail/StepperField'
import { fitScale } from '../../utils/frameGeometry'
import { selectedFrameSx, timelineItemSx } from '../state-detail/timelineStyles'
import { sectionLabelSx, settingGridSx, settingLabelSx } from './actionStyles'
import { StepCanvas, type StepScene } from './StepCanvas'

const THUMB_SIZE = { width: 44, height: 44 }

type ActionTimelineProps = StepScene & {
  steps: ResolvedVisualStep[]
  timing?: {
    id: string
    duration: number
    onChange: (duration: number) => void
    onRemove: () => void
  }
  shownIndex: number
  isPlaying: boolean
  onTogglePlay: () => void
  onSelect: (index: number) => void
  /** Not possible while the side is linked. */
  onAdd?: () => void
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

export function ActionTimeline({ steps, timing, shownIndex, isPlaying, onTogglePlay, onSelect, onAdd, ...scene }: ActionTimelineProps) {
  const { width, height } = scene.baseFrame
  const scale = fitScale({ width: width * 3, height: height * 3 }, THUMB_SIZE)
  const playLabel = isPlaying ? 'Pause action' : 'Play action'

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flexShrink: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 24 }}>
        <Typography sx={sectionLabelSx}>Steps</Typography>
        {timing && (
          <Tooltip title="Delete step">
            <IconButton size="small" onClick={timing.onRemove} sx={{ p: 0.5, color: 'text.secondary' }}>
              <DeleteIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        )}
      </Box>
      {/* The space around the frames is for the glow of the selected one. */}
      <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', px: 0.5, pt: 0.5, pb: 0.5, scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.12) transparent' }}>
        <Box sx={{ flexShrink: 0 }}>
          <Tooltip title={steps.length > 1 ? playLabel : 'Needs at least two steps'}>
            <span>
              <ButtonBase aria-label={playLabel} disabled={steps.length < 2} onClick={onTogglePlay} sx={itemSx}>
                {isPlaying ? <PauseIcon sx={{ fontSize: 18 }} /> : <PlayArrowIcon sx={{ fontSize: 18 }} />}
              </ButtonBase>
            </span>
          </Tooltip>
          <Typography sx={captionSx}>Play</Typography>
        </Box>
        {steps.map((step, index) => {
          const isShown = index === shownIndex
          return (
            <Box key={step.id} sx={{ flexShrink: 0 }}>
              <ButtonBase
                aria-label={`Step ${index + 1}`} title={`Step ${index + 1}`}
                aria-pressed={isShown}
                onClick={() => onSelect(index)}
                sx={{ ...itemSx, ...(isShown && { ...selectedFrameSx, '&:hover': { background: 'rgba(93,158,255,0.14)' } }) }}
              >
                <StepCanvas {...scene} step={step} scale={scale} />
              </ButtonBase>
              <Typography sx={{ ...captionSx, ...(isShown && { color: '#5d9eff' }) }}>{index + 1}</Typography>
            </Box>
          )
        })}
        {onAdd && (
          <Box sx={{ flexShrink: 0 }}>
            <Tooltip title="Add a step without a pose or held art">
              <ButtonBase aria-label="Add step" onClick={onAdd} sx={itemSx}><AddIcon sx={{ fontSize: 18 }} /></ButtonBase>
            </Tooltip>
            <Typography sx={captionSx}>Add</Typography>
          </Box>
        )}
      </Box>
      {timing && (
        <Box sx={settingGridSx('24px')}>
          <Typography sx={settingLabelSx}>Duration</Typography>
          <StepperField key={timing.id} label="Step duration" value={timing.duration} min={1} max={ACTION_LIMITS.duration} onChange={timing.onChange} />
          <Typography sx={settingLabelSx}>ms</Typography>
        </Box>
      )}
    </Box>
  )
}
