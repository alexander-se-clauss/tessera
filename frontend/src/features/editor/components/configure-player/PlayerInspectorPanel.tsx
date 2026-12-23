import { Box } from '@mui/material'
import { SpriteSelectControl } from './SpriteSelectControl'
import { MovementSpeedControl } from './MovementSpeedControl'
import { CollisionBoxControls } from './CollisionBoxControls'
import { MirrorMovementControls } from './MirrorMovementControls'
import type { SpriteOption } from './types'
import { playerSpeed, type CollisionErrors, type PlayerConfigForm } from './playerConfigForm'

function getSpeedLabel(speed: number) {
  if (speed < 2.5) return 'Slow'
  if (speed > 6) return 'Fast'
  return 'Normal'
}

type PlayerInspectorPanelProps = {
  sprites: SpriteOption[]
  form: PlayerConfigForm
  errors: CollisionErrors
  onChange: (changes: Partial<PlayerConfigForm>) => void
}

export function PlayerInspectorPanel({ sprites, form, errors, onChange }: PlayerInspectorPanelProps) {
  const speed = playerSpeed(form.moveSpeed)
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
      }}
    >
      <SpriteSelectControl
        sprites={sprites}
        value={form.spriteId}
        onChange={value => onChange({ spriteId: value })}
      />

      <MovementSpeedControl
        value={speed}
        onChange={value => onChange({ moveSpeed: String(value) })}
        speedLabel={getSpeedLabel(speed)}
      />

      <CollisionBoxControls
        width={form.collisionWidth}
        height={form.collisionHeight}
        offsetX={form.collisionOffsetX}
        offsetY={form.collisionOffsetY}
        errors={errors}
        onWidthChange={value => onChange({ collisionWidth: value })}
        onHeightChange={value => onChange({ collisionHeight: value })}
        onOffsetXChange={value => onChange({ collisionOffsetX: value })}
        onOffsetYChange={value => onChange({ collisionOffsetY: value })}
      />

      <MirrorMovementControls
        leftToRight={form.mirrorLeftToRight}
        rightToLeft={form.mirrorRightToLeft}
        onLeftToRightChange={value => onChange({ mirrorLeftToRight: value })}
        onRightToLeftChange={value => onChange({ mirrorRightToLeft: value })}
      />
    </Box>
  )
}
