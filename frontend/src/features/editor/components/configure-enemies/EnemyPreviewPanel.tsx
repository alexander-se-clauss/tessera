import EditIcon from '@mui/icons-material/Edit'
import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import { Box, Button, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { FACINGS, type Facing } from '../../model/spriteActions'
import { missingWalkDirections, walkFrames } from '../../model/spriteAnimation'
import { DirectionPicker } from '../../sprites/components/DirectionPicker'
import { PreviewButton } from '../../sprites/components/inspector/PreviewArea'
import { useStepPlayer } from '../../sprites/hooks/useStepPlayer'
import { facingLabel } from '../../sprites/model/actionDraft'
import type { CollisionArea } from '../actor-settings/actorForm'
import { ActorPreviewPanel } from '../actor-settings/ActorPreviewPanel'
import { hintSx, previewColumnSx } from '../actor-settings/panelStyles'
import { placedFrameSource } from '../actor-settings/spriteOptions'
import type { SpriteOption } from '../actor-settings/types'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'

type EnemyPreviewPanelProps = {
  /** Null if the sprite is missing. */
  sprite: SpriteOption | null
  /** All sprites of the project, for the parts of the frames. */
  sprites: SpriteOption[]
  collisionBox: CollisionArea
  onResizeBox: (box: CollisionArea) => void
  onEditSprite: () => void
}

/** Shows how the enemy walks in each direction, with its collision box. */
export function EnemyPreviewPanel({ sprite, sprites, collisionBox, onResizeBox, onEditSprite }: EnemyPreviewPanelProps) {
  const [facing, setFacing] = useState<Facing>('down')
  const [showGrid, setShowGrid] = useState(true)
  const definition = sprite?.sprite ?? null

  /** The same frames as in the game. */
  const frames = useMemo(() => (definition && Object.fromEntries(FACINGS.map((side) => [
    side,
    walkFrames(definition, side).map((placed) => ({ duration: placed.frame.duration, source: placedFrameSource(definition, placed, sprites.map((option) => option.sprite)) })),
  ])) as Record<Facing, Array<{ duration: number; source: ReturnType<typeof placedFrameSource> }>>), [definition, sprites])
  const missing = definition ? missingWalkDirections(definition) : []
  const shown = frames?.[facing] ?? []
  const player = useStepPlayer(shown)
  const canPlay = shown.length > 1

  return (
    <Box sx={{ ...previewColumnSx, gap: 1.5 }}>
      <DirectionPicker selected={facing} onSelect={setFacing} status={(side) => (missing.includes(side) ? 'empty' : 'ready')} />
      <ActorPreviewPanel
        frame={shown[player.index ?? 0]?.source ?? null}
        allFrames={FACINGS.flatMap((side) => (frames?.[side] ?? []).map(({ source }) => source))}
        collisionBox={collisionBox}
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid((current) => !current)}
        onResizeBox={onResizeBox}
        controls={(
          <PreviewButton
            label={player.isPlaying ? 'Pause preview' : 'Play preview'} hint={canPlay ? undefined : 'Animation needs at least two frames'}
            disabled={!canPlay} onClick={player.isPlaying ? player.stop : player.play}
          >
            {player.isPlaying ? <PauseIcon sx={{ fontSize: 16 }} /> : <PlayArrowIcon sx={{ fontSize: 16 }} />}
          </PreviewButton>
        )}
      />
      {missing.length > 0 && (
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
          <Typography role="status" sx={{ ...hintSx, flex: 1, minWidth: 200, color: 'warning.main' }}>
            {missing.length === FACINGS.length
              ? 'The sprite has no walk animations.'
              : `The sprite has no walk animation for: ${missing.map(facingLabel).join(', ')}.`}
          </Typography>
          <Button startIcon={<EditIcon sx={{ fontSize: 16 }} />} onClick={onEditSprite} sx={dialogSecondaryButtonSx}>Edit sprite</Button>
        </Box>
      )}
    </Box>
  )
}
