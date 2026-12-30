import MouseIcon from '@mui/icons-material/Mouse'
import BrushRoundedIcon from '@mui/icons-material/BrushRounded'
import CropFreeRoundedIcon from '@mui/icons-material/CropFreeRounded'
import DeleteSweepRoundedIcon from '@mui/icons-material/DeleteSweepRounded'
import GridOnRoundedIcon from '@mui/icons-material/GridOnRounded'
import PauseRoundedIcon from '@mui/icons-material/PauseRounded'
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import { Box, Tooltip } from '@mui/material'
import type { ReactNode } from 'react'
import type { DrawMode } from '../model'
import { EditorToolbar, EditorToolbarButton } from './EditorToolbar'
import { PlayMessage } from './PlayMessage'
import { StartMenu, type StartPositions } from './StartMenu'

type EditorToolsProps = {
  /** Null where nothing can be drawn. The drawing tools are hidden then. */
  drawMode: DrawMode | null
  showGrid: boolean
  gameRunning: boolean
  gamePaused: boolean
  /** Why the preview cannot start, or null. */
  playBlockedReason: string | null
  /** Shown next to Play after an attempt to start. */
  playMessage: string | null
  /** Null without a project. */
  start: StartPositions | null
  onSelectDrawMode: (drawMode: DrawMode) => void
  onToggleGrid: () => void
  onPlayPause: () => void
}

const drawTools: Array<{ mode: DrawMode; label: string; icon: ReactNode }> = [
  { mode: 'select', label: 'Select', icon: <MouseIcon /> },
  { mode: 'single', label: 'Brush', icon: <BrushRoundedIcon /> },
  { mode: 'erase', label: 'Eraser', icon: <DeleteSweepRoundedIcon /> },
  { mode: 'area', label: 'Rect', icon: <CropFreeRoundedIcon /> },
]

/** In the color of the marker "T" on the map. */
const testPositionMarkSx = { position: 'absolute', top: 5, right: 5, width: 6, height: 6, borderRadius: '50%', bgcolor: '#EF9F27', pointerEvents: 'none' }

/** The tools of the map. They float at the bottom of the canvas, which has to keep `CANVAS_TOOLS_SPACE` free there. */
export function EditorTools({
  drawMode, showGrid, gameRunning, gamePaused, playBlockedReason, playMessage, start, onSelectDrawMode, onToggleGrid, onPlayPause,
}: EditorToolsProps) {
  const playing = gameRunning && !gamePaused
  const hasTestPosition = start !== null && start.testPosition !== null
  const playTitle = playing ? 'Pause (F10)' : playBlockedReason ? `Play (F10): ${playBlockedReason}` : hasTestPosition ? 'Play from the test position (F10)' : 'Play (F10)'
  return (
    <EditorToolbar sx={{ position: 'absolute', zIndex: 3, bottom: 16, left: '50%', transform: 'translateX(-50%)' }}>
      {drawMode !== null && drawTools.map(({ mode, label, icon }) => (
        <Tool key={mode} title={label}>
          <EditorToolbarButton icon={icon} label={label} active={drawMode === mode} pressed={drawMode === mode} onClick={() => onSelectDrawMode(mode)} />
        </Tool>
      ))}
      <Tool title={showGrid ? 'Hide grid' : 'Show grid'} spaceBefore={drawMode !== null}>
        <EditorToolbarButton icon={<GridOnRoundedIcon />} label="Grid" active={showGrid} pressed={showGrid} onClick={onToggleGrid} />
      </Tool>
      <Tool title={playMessage ? '' : playTitle} spaceBefore>
        <EditorToolbarButton icon={playing ? <PauseRoundedIcon /> : <PlayArrowRoundedIcon />} label={playing ? 'Pause' : 'Play'} active={playing} onClick={onPlayPause} />
        {hasTestPosition && <Box data-testid="test-position-mark" sx={testPositionMarkSx} />}
        <PlayMessage text={playMessage} sx={{ bottom: 'calc(100% + 16px)', left: '50%', transform: 'translateX(-50%)' }} />
      </Tool>
      {start && <StartMenu {...start} blockedReason={playBlockedReason} isPlaying={playing} />}
    </EditorToolbar>
  )
}

function Tool({ title, spaceBefore = false, children }: { title: string; spaceBefore?: boolean; children: ReactNode }) {
  return (
    <Tooltip title={title} placement="top" describeChild>
      <Box sx={{ position: 'relative', display: 'inline-flex', ml: spaceBefore ? 1 : 0 }}>{children}</Box>
    </Tooltip>
  )
}
