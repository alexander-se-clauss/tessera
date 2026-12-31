import { Box, Typography } from '@mui/material'
import type { SpriteActionStep } from '../../../model/spriteActions'
import type { Size } from '../../../model/spritePlacement'
import { ACTION_LIMITS, NO_POSE } from '../../model/actionDraft'
import { FlipButton, RemoveButton, SheetRow } from '../inspector/PartSettings'
import { PositionRow } from '../inspector/PositionRow'
import { settingGridSx, settingLabelSx } from './actionStyles'

type PoseSettingsProps = {
  step: SpriteActionStep
  baseFrame: Size
  /** Size of the image that the pose is cut from. Null while it is unknown. */
  sheet: Size | null
  onChange: (changes: Partial<SpriteActionStep>) => void
}

const LIMIT = { x: ACTION_LIMITS.offset, y: ACTION_LIMITS.offset }

export function PoseSettings({ step, baseFrame, sheet, onChange }: PoseSettingsProps) {
  const { body, flipBody = false, bodyOffsetX = 0, bodyOffsetY = 0 } = step
  return (
    <Box sx={{ ...settingGridSx('auto'), minHeight: 36 }}>
      <Typography sx={settingLabelSx}>Pose</Typography>
      <Typography sx={{ fontSize: 13 }}>{body ? 'Own frame' : 'Idle pose'}</Typography>
      {body ? (
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <FlipButton label="Flip pose" isFlipped={flipBody} onChange={(value) => onChange({ flipBody: value })} />
          <RemoveButton label="Remove pose" onClick={() => onChange(NO_POSE)} />
        </Box>
      ) : <Box />}
      {body && (
        <>
          <SheetRow label="Pose" frame={body} baseFrame={baseFrame} sheet={sheet} onChange={(frame) => onChange({ body: frame })} />
          <PositionRow
            caption="Offset" hint="Moves the pose from its usual place" label="Pose" x={bodyOffsetX} y={bodyOffsetY} min={-ACTION_LIMITS.offset} max={LIMIT}
            onChange={({ x = bodyOffsetX, y = bodyOffsetY }) => onChange({ bodyOffsetX: x, bodyOffsetY: y })}
          />
        </>
      )}
    </Box>
  )
}
