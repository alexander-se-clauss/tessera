import { Box, FormControl, InputLabel, MenuItem, Select, Switch, TextField, Typography } from '@mui/material'
import type { MapEvent, MapObject, ObjectInstanceProperties, ObjectStateDef, TriggerCondition } from '../../model/types'
import { firedTriggerIds, unusedTriggerId } from '../../model/triggerIds'
import { ctrlSx, sectionLabelSx } from './objectInspectorStyles'

type ObjectTriggerControlsProps = {
  objectId: string
  draft: ObjectInstanceProperties
  mapObjects: MapObject[]
  mapEvents: MapEvent[]
  isPushable: boolean
  isStateful: boolean
  stateDefs: ObjectStateDef[]
  /** Whether the tile has transitions "On Trigger". */
  hasTriggerTransitions: boolean
  /** Receives the complete next draft. */
  onChange: (next: ObjectInstanceProperties) => void
}

/** The sections "Emits trigger" and "Listens for trigger" of the object inspector. */
export function ObjectTriggerControls({ objectId, draft, mapObjects, mapEvents, isPushable, isStateful, stateDefs, hasTriggerTransitions, onChange }: ObjectTriggerControlsProps) {
  const emitterEnabled = Boolean(draft.emitter)
  const listenerEnabled = Boolean(draft.listener)
  const availableTriggerIds = firedTriggerIds(mapObjects.filter((object) => object.id !== objectId), mapEvents)
  const listenerTriggerBroken = listenerEnabled && Boolean(draft.listener?.triggerId) &&
    !availableTriggerIds.includes(draft.listener!.triggerId)
  const availableConditions: Array<{ value: TriggerCondition; label: string }> = [
    ...(isPushable ? [{ value: 'on_pushed' as const, label: 'On pushed' }] : []),
    { value: 'on_touched' as const, label: 'On touched' },
    { value: 'on_interact' as const, label: 'On interact' },
    { value: 'on_state_change' as const, label: 'On state change' },
  ]

  return (
    <>
      {/* Emits trigger */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
          <Typography sx={sectionLabelSx}>Emits trigger</Typography>
          <Switch
            size="small"
            checked={emitterEnabled}
            onChange={(event) => {
              if (event.target.checked) {
                const nextId = unusedTriggerId(mapObjects, mapEvents)
                onChange({ ...draft, emitter: { triggerId: nextId, condition: availableConditions[0]?.value ?? 'on_touched' } })
              } else {
                const rest = { ...draft }
                delete rest.emitter
                onChange(rest as ObjectInstanceProperties)
              }
            }}
          />
        </Box>
        {emitterEnabled && draft.emitter ? (
          <>
            <TextField
              size="small"
              label="Trigger ID"
              sx={{
                ...ctrlSx,
                ...(mapObjects.some(o => o.id !== objectId && o.properties.emitter?.triggerId === draft.emitter!.triggerId)
                  ? { '& .MuiOutlinedInput-notchedOutline': { borderColor: '#f44336 !important' } }
                  : {}),
              }}
              value={draft.emitter.triggerId}
              helperText={
                mapObjects.some(o => o.id !== objectId && o.properties.emitter?.triggerId === draft.emitter!.triggerId)
                  ? 'Trigger ID already in use on this map'
                  : undefined
              }
              slotProps={{ formHelperText: { sx: { color: '#f44336', mt: 0.25, mx: 0 } } }}
              onChange={(event) => onChange({ ...draft, emitter: { ...draft.emitter!, triggerId: event.target.value } })}
            />
            <FormControl size="small" fullWidth sx={ctrlSx}>
              <InputLabel>Condition</InputLabel>
              <Select
                label="Condition"
                value={draft.emitter.condition}
                onChange={(event) => onChange({ ...draft, emitter: { ...draft.emitter!, condition: event.target.value as TriggerCondition } })}
              >
                {availableConditions.map(c => (
                  <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </>
        ) : null}
      </Box>

      {/* Listens for trigger — stateful objects only */}
      {isStateful ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
            <Typography sx={sectionLabelSx}>Listens for trigger</Typography>
            <Switch
              size="small"
              checked={listenerEnabled}
              onChange={(event) => {
                if (event.target.checked) {
                  onChange({ ...draft, listener: { triggerId: availableTriggerIds[0] ?? '', targetStateId: hasTriggerTransitions ? undefined : stateDefs[0]?.id } })
                } else {
                  const rest = { ...draft }
                  delete rest.listener
                  onChange(rest as ObjectInstanceProperties)
                }
              }}
            />
          </Box>
          {listenerEnabled && draft.listener ? (
            <>
              <FormControl
                size="small"
                fullWidth
                sx={{
                  ...ctrlSx,
                  ...(listenerTriggerBroken ? { '& .MuiOutlinedInput-notchedOutline': { borderColor: '#f44336 !important' } } : {}),
                }}
              >
                <InputLabel>Trigger ID</InputLabel>
                <Select
                  label="Trigger ID"
                  value={draft.listener.triggerId}
                  disabled={availableTriggerIds.length === 0 && !listenerTriggerBroken}
                  onChange={(event) => onChange({ ...draft, listener: { ...draft.listener!, triggerId: event.target.value } })}
                >
                  {availableTriggerIds.length === 0 && !listenerTriggerBroken ? (
                    <MenuItem value="" disabled>No triggers defined on this map</MenuItem>
                  ) : null}
                  {listenerTriggerBroken ? (
                    <MenuItem value={draft.listener.triggerId} sx={{ color: '#f44336' }}>{draft.listener.triggerId}</MenuItem>
                  ) : null}
                  {availableTriggerIds.map(id => (
                    <MenuItem key={id} value={id}>{id}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              {listenerTriggerBroken ? (
                <Typography sx={{ fontSize: 11, color: '#f44336', mt: -0.75 }}>Trigger no longer exists</Typography>
              ) : null}
              <FormControl size="small" fullWidth sx={ctrlSx}>
                <InputLabel shrink>Target state</InputLabel>
                <Select
                  label="Target state"
                  notched
                  displayEmpty
                  value={draft.listener.targetStateId ?? ''}
                  onChange={(event) => onChange({ ...draft, listener: { ...draft.listener!, targetStateId: event.target.value || undefined } })}
                >
                  {stateDefs.length === 0 ? <MenuItem value="" disabled>No states defined</MenuItem> : (
                    <MenuItem value="">Follow the transitions of the tile</MenuItem>
                  )}
                  {stateDefs.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
                </Select>
              </FormControl>
            </>
          ) : null}
        </Box>
      ) : null}
    </>
  )
}
