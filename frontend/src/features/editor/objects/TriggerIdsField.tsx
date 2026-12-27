import { Checkbox, MenuItem, TextField, Typography } from '@mui/material'
import { hintSx } from './objectInspectorStyles'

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
      <TextField
        select label="Trigger IDs"
        fullWidth
        error={missingIds.length > 0}
        helperText={missingIds.length > 0 && (triggerIds.length > 1 ? `No longer exists: ${missingIds.join(', ')}` : 'Trigger no longer exists')}
        value={triggerIds}
        disabled={availableTriggerIds.length === 0 && missingIds.length === 0}
        // At least one ID stays.
        onChange={({ target }) => { if (Array.isArray(target.value) && target.value.length > 0) onChange(target.value) }}
        slotProps={{ select: { multiple: true, renderValue: () => triggerIds.join(', ') } }}
      >
        {[...missingIds, ...availableTriggerIds].map((id) => (
          <MenuItem key={id} value={id} sx={{ gap: 0.5, ...(missingIds.includes(id) && { color: 'error.main' }) }}>
            <Checkbox checked={triggerIds.includes(id)} />
            {id}
          </MenuItem>
        ))}
      </TextField>
      {availableTriggerIds.length === 0 && missingIds.length === 0 ? <Typography sx={hintSx}>No triggers defined on this map.</Typography> : null}
      {triggerIds.length > 1 ? <Typography sx={hintSx}>Waits for all of them, in any order.</Typography> : null}
    </>
  )
}
