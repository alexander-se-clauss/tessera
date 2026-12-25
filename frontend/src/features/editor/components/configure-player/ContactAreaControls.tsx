import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/DeleteOutlined'
import { Box, Button, Typography } from '@mui/material'
import type { Rect } from '../../model/itemActions'
import { sectionLabelSx } from '../../sprites/components/action/actionStyles'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { WholeNumberField } from './DraftFields'
import { EQUIPMENT_LIMITS } from './itemDraft'

const { pixels } = EQUIPMENT_LIMITS
const FIELDS = [['x', 'X (px)', -pixels], ['y', 'Y (px)', -pixels], ['width', 'Width (px)', 1], ['height', 'Height (px)', 1]] as const

type ContactAreaControlsProps = {
  stepNumber: number
  area: Rect | null
  /** Null removes the area. */
  onChange: (area: Rect | null) => void
  onAdd: () => void
}

/** The area that one step hits, relative to the upper left corner of the base frame. */
export function ContactAreaControls({ stepNumber, area, onChange, onAdd }: ContactAreaControlsProps) {
  return (
    <Box role="group" aria-label={`Contact area of step ${stepNumber}`} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography sx={sectionLabelSx}>{`Contact area of step ${stepNumber}`}</Typography>
      {area ? (
        <>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 1, pt: 0.5 }}>
            {FIELDS.map(([field, label, min]) => (
              <WholeNumberField key={field} label={label} value={area[field]} min={min} max={pixels} onChange={(value) => onChange({ ...area, [field]: value })} sx={{ width: 104 }} />
            ))}
            <Button startIcon={<DeleteIcon sx={{ fontSize: 16 }} />} onClick={() => onChange(null)} sx={dialogSecondaryButtonSx}>Remove area</Button>
          </Box>
          <Typography sx={{ fontSize: 12, color: 'rgba(220,230,245,0.52)' }}>Drag the area on the guide, or use the arrow keys on it. Shift and the arrow keys change the size.</Typography>
        </>
      ) : (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>This step hits nothing.</Typography>
          <Button startIcon={<AddIcon sx={{ fontSize: 16 }} />} onClick={onAdd} sx={dialogSecondaryButtonSx}>Add contact area</Button>
        </Box>
      )}
    </Box>
  )
}
