import { Checkbox, FormControlLabel } from '@mui/material'
import type { SpriteFrame } from '../../types/sprite'
import { DurationRow } from '../inspector/DurationRow'
import { PositionRow } from '../inspector/PositionRow'

type Props = {
  frame: SpriteFrame
  onUpdate: (updates: Partial<SpriteFrame>) => void
}

export function FrameSettings({ frame, onUpdate }: Props) {
  return (
    <>
      <DurationRow label="Duration" value={frame.duration} max={9999} onChange={(duration) => onUpdate({ duration })} />
      <PositionRow
        caption="Offset" label="Offset" x={frame.offsetX} y={frame.offsetY}
        min={-15} max={{ x: 15, y: 15 }}
        onChange={({ x, y }) => onUpdate(x === undefined ? { offsetY: y } : { offsetX: x })}
      />
      <FormControlLabel
        sx={{ m: 0, color: 'text.secondary', '& .MuiTypography-root': { fontSize: 13 } }}
        control={<Checkbox size="small" checked={frame.flipX ?? frame.flip ?? false}
          onChange={(_, flipX) => onUpdate({ flipX })} />}
        label="Flip this frame horizontally"
      />
    </>
  )
}
