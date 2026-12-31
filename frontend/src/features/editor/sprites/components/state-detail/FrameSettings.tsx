import { Checkbox, FormControlLabel } from '@mui/material'
import type { SpriteFrame } from '../../types/sprite'
import { isComposed } from '../../../model/spriteParts'
import { ACTION_LIMITS } from '../../model/actionDraft'
import { PositionRow } from '../inspector/PositionRow'

type Props = {
  frame: SpriteFrame
  onUpdate: (updates: Partial<SpriteFrame>) => void
}

export function FrameSettings({ frame, onUpdate }: Props) {
  return (
    <>
      <PositionRow
        caption="Offset" label="Offset" x={frame.offsetX} y={frame.offsetY}
        min={-15} max={{ x: 15, y: 15 }}
        onChange={({ x, y }) => onUpdate(x === undefined ? { offsetY: y } : { offsetX: x })}
      />
      {isComposed(frame) && (
        <PositionRow
          caption="Place" hint="Moves the frame from the upper left corner of the character" label="Place" x={frame.placeX ?? 0} y={frame.placeY ?? 0}
          min={-ACTION_LIMITS.offset} max={{ x: ACTION_LIMITS.offset, y: ACTION_LIMITS.offset }}
          onChange={({ x, y }) => onUpdate(x === undefined ? { placeY: y || undefined } : { placeX: x || undefined })}
        />
      )}
      <FormControlLabel
        control={<Checkbox checked={frame.flipX ?? frame.flip ?? false}
          onChange={(_, flipX) => onUpdate({ flipX })} />}
        label="Flip this frame horizontally"
      />
    </>
  )
}
