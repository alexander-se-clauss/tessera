import { Checkbox, FormControl, InputLabel, MenuItem, Select, Typography } from '@mui/material'
import { ctrlSx, hintSx } from './objectInspectorStyles'

type TriggerIdsFieldProps = {
  /** The IDs that the object or event waits for. */
  triggerIds: string[]
  /** The IDs that something else on the map sends. */
  availableTriggerIds: string[]
  /** Receives at least one ID. */
  onChange: (triggerIds: string[]) => void
}

/** Chooses the triggers that an object or event listens to. Marks the ones that nothing sends any more. */
export function TriggerIdsField({ triggerIds, availableTriggerIds, onChange }: TriggerIdsFieldProps) {
  const missingIds = triggerIds.filter((id) => !availableTriggerIds.includes(id))
  return (
    <>
      <FormControl
        size="small"
        fullWidth
        sx={{ ...ctrlSx, ...(missingIds.length > 0 ? { '& .MuiOutlinedInput-notchedOutline': { borderColor: '#f44336 !important' } } : {}) }}
      >
        <InputLabel>Trigger IDs</InputLabel>
        <Select
          label="Trigger IDs"
          multiple
          value={triggerIds}
          renderValue={(ids) => ids.join(', ')}
          disabled={availableTriggerIds.length === 0 && missingIds.length === 0}
          // At least one ID stays.
          onChange={({ target }) => { if (Array.isArray(target.value) && target.value.length > 0) onChange(target.value) }}
        >
          {[...missingIds, ...availableTriggerIds].map((id) => (
            <MenuItem key={id} value={id} sx={{ gap: 0.5, ...(missingIds.includes(id) && { color: '#f44336' }) }}>
              <Checkbox size="small" checked={triggerIds.includes(id)} sx={{ p: 0.5 }} />
              {id}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      {missingIds.length > 0 ? (
        <Typography sx={{ fontSize: 11, color: '#f44336', mt: -0.75 }}>
          {triggerIds.length > 1 ? `No longer exists: ${missingIds.join(', ')}` : 'Trigger no longer exists'}
        </Typography>
      ) : null}
      {availableTriggerIds.length === 0 && missingIds.length === 0 ? <Typography sx={hintSx}>No triggers defined on this map.</Typography> : null}
      {triggerIds.length > 1 ? <Typography sx={hintSx}>Waits for all of them, in any order.</Typography> : null}
    </>
  )
}
