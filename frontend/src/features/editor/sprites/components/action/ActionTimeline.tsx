import type { ResolvedVisualStep } from '../../../model/spriteActions'
import { fitScale } from '../../utils/frameGeometry'
import { Timeline } from '../inspector/Timeline'
import { StepCanvas, type StepScene } from './StepCanvas'

const THUMB_SIZE = { width: 44, height: 44 }

type ActionTimelineProps = StepScene & {
  steps: ResolvedVisualStep[]
  onRemove?: () => void
  shownIndex: number
  isPlaying: boolean
  onTogglePlay: () => void
  onSelect: (index: number) => void
  /** Not possible while the side is linked. */
  onAdd?: () => void
}

export function ActionTimeline({ steps, onRemove, shownIndex, isPlaying, onTogglePlay, onSelect, onAdd, ...scene }: ActionTimelineProps) {
  const { width, height } = scene.baseFrame
  const scale = fitScale({ width: width * 3, height: height * 3 }, THUMB_SIZE)
  return (
    <Timeline
      subject="action" itemName="step" selectedIndex={shownIndex}
      isPlaying={isPlaying} onTogglePlay={onTogglePlay} onSelect={onSelect} onRemove={onRemove}
      onAdd={onAdd} addHint="Add a step without a pose or held art"
      items={steps.map((step) => ({ key: step.id, content: <StepCanvas {...scene} step={step} scale={scale} /> }))}
    />
  )
}
