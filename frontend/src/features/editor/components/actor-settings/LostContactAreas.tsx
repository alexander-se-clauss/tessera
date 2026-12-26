import { Box, Button, Typography } from '@mui/material'
import type { Rect } from '../../model/itemActions'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'

type LostContactAreasProps = {
  areas: Array<{ stepId: string; area: Rect }>
  /** Null if the selected step cannot take an area: it has one already, or the side is mirrored. */
  stepNumber: number | null
  onMove: (stepId: string) => void
  onRemove: (stepIds: string[]) => void
}

/** Areas whose step was deleted, or belongs to another animation. They hit nothing until they get a new step. */
export function LostContactAreas({ areas, stepNumber, onMove, onRemove }: LostContactAreasProps) {
  return (
    <Box role="group" aria-label="Contact areas without a step" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography role="status" sx={{ fontSize: 13, lineHeight: 1.5, color: 'warning.main' }}>
        {areas.length === 1
          ? 'A contact area has no step in this animation and hits nothing. Select a step without a contact area to use it there, or remove it.'
          : `${areas.length} contact areas have no step in this animation and hit nothing. Select a step without a contact area to use them there, or remove them.`}
      </Typography>
      {areas.map(({ stepId, area }) => {
        const name = `${area.width}×${area.height} px at ${area.x}, ${area.y}`
        return (
          <Box key={stepId} sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
            <Typography sx={{ fontSize: 13, flex: 1, minWidth: 140 }}>{name}</Typography>
            {stepNumber !== null && (
              <Button aria-label={`Use ${name} for step ${stepNumber}`} onClick={() => onMove(stepId)} sx={dialogSecondaryButtonSx}>{`Use for step ${stepNumber}`}</Button>
            )}
            <Button aria-label={`Remove ${name}`} onClick={() => onRemove([stepId])} sx={dialogSecondaryButtonSx}>Remove</Button>
          </Box>
        )
      })}
      {areas.length > 1 && <Button onClick={() => onRemove(areas.map(({ stepId }) => stepId))} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start' }}>Remove all</Button>}
    </Box>
  )
}
