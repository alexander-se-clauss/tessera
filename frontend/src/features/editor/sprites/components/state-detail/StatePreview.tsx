import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import type { RefObject } from 'react'
import { PreviewArea, PreviewButton } from '../inspector/PreviewArea'

type Props = {
  previewCanvasRef: RefObject<HTMLCanvasElement | null>
  playing: boolean
  canPlayAnimation: boolean
  onToggle: () => void
}

export function StatePreview({ previewCanvasRef, playing, canPlayAnimation, onToggle }: Props) {
  return (
    <PreviewArea
      controls={(
        <PreviewButton
          label={playing ? 'Pause preview' : 'Play preview'} hint={canPlayAnimation ? undefined : 'Animation needs at least two frames'}
          disabled={!canPlayAnimation} onClick={onToggle}
        >
          {playing ? <PauseIcon sx={{ fontSize: 16 }} /> : <PlayArrowIcon sx={{ fontSize: 16 }} />}
        </PreviewButton>
      )}
    >
      <canvas ref={previewCanvasRef} style={{ display: 'block', imageRendering: 'pixelated', maxWidth: '100%', maxHeight: '100%' }} />
    </PreviewArea>
  )
}
