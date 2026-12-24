import { Box, FormControl, InputLabel, MenuItem, Select, Switch, TextField, Typography } from '@mui/material'
import type { MapEvent, MapObject, ObjectInstanceProperties, ObjectStateDef, TriggerCondition } from '../../model/types'
import { firedTriggerIds, unusedTriggerId } from '../../model/triggerIds'
import { ctrlSx, sectionLabelSx } from './objectInspectorStyles'

const CONDITION_LABELS: Record<TriggerCondition, string> = {
  on_pushed: 'On pushed',
  on_touched: 'On touched',
  on_interact: 'On interact',
  on_state_change: 'On state change',
}

type ObjectTriggerControlsProps = {
  objectId: string
  draft: ObjectInstanceProperties
  mapObjects: MapObject[]
  mapEvents: MapEvent[]
  isPushable: boolean
  /** Empty for an object without states. */
  stateDefs: ObjectStateDef[]
  /** Whether the tile has transitions "On Trigger". */
  hasTriggerTransitions: boolean
  /** Receives the complete next draft. */
  onChange: (next: ObjectInstanceProperties) => void
}

/** The sections "Sends trigger" and "Listens to trigger" of the object inspector. */
export function ObjectTriggerControls({ objectId, draft, mapObjects, mapEvents, isPushable, stateDefs, hasTriggerTransitions, onChange }: ObjectTriggerControlsProps) {
  const emitterEnabled = Boolean(draft.emitter)
  const listenerEnabled = Boolean(draft.listener)
  const availableTriggerIds = firedTriggerIds(mapObjects.filter((object) => object.id !== objectId), mapEvents)
  const listenerTriggerBroken = listenerEnabled && Boolean(draft.listener?.triggerId) &&
    !availableTriggerIds.includes(draft.listener!.triggerId)
  const hasStates = stateDefs.length > 0
  // An object with states always sends when its state changes. A condition saved before is shown until it is changed.
  const offeredConditions: TriggerCondition[] = hasStates
    ? ['on_state_change']
    : [...(isPushable ? ['on_pushed' as const] : []), 'on_touched', 'on_interact']
  const savedCondition = draft.emitter?.condition
  const isSavedConditionOffered = !savedCondition || offeredConditions.includes(savedCondition)
  const shownConditions = isSavedConditionOffered ? offeredConditions : [savedCondition, ...offeredConditions]

  return (
    <>
      {/* Sends trigger */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
          <Typography sx={sectionLabelSx}>Sends trigger</Typography>
          <Switch
            size="small"
            checked={emitterEnabled}
            onChange={(event) => {
              if (event.target.checked) {
                const nextId = unusedTriggerId(mapObjects, mapEvents)
                onChange({ ...draft, emitter: { triggerId: nextId, condition: offeredConditions[0] } })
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
            {shownConditions.length > 1 ? (
              <FormControl size="small" fullWidth sx={ctrlSx}>
                <InputLabel>Condition</InputLabel>
                <Select
                  label="Condition"
                  value={draft.emitter.condition}
                  onChange={(event) => onChange({ ...draft, emitter: { ...draft.emitter!, condition: event.target.value as TriggerCondition } })}
                >
                  {shownConditions.map((condition) => <MenuItem key={condition} value={condition}>{CONDITION_LABELS[condition]}</MenuItem>)}
                </Select>
              </FormControl>
            ) : (
              <Typography sx={{ fontSize: 12, color: '#8f9baa' }}>Sent each time the state changes.</Typography>
            )}
          </>
        ) : null}
      </Box>

      {/* Listens to trigger — only objects with states */}
      {hasStates ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
            <Typography sx={sectionLabelSx}>Listens to trigger</Typography>
            <Switch
              size="small"
              checked={listenerEnabled}
              onChange={(event) => {
                if (event.target.checked) {
                  onChange({ ...draft, listener: { triggerId: availableTriggerIds[0] ?? '', targetStateId: undefined } })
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
                  <MenuItem value="">Follow the transitions of the tile</MenuItem>
                  {stateDefs.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
                </Select>
              </FormControl>
              {!draft.listener.targetStateId && !hasTriggerTransitions ? (
                <Typography sx={{ fontSize: 12, color: '#8f9baa' }}>
                  The tile has no transition "On trigger". Add one in the tileset, or choose a state here.
                </Typography>
              ) : null}
            </>
          ) : null}
        </Box>
      ) : null}
    </>
  )
}
