import { Box, Checkbox, FormControl, InputLabel, MenuItem, Select, Switch, Typography } from '@mui/material'
import type { MapEvent, MapObject, ObjectInstanceProperties, ObjectStateDef, PlacedEnemy, TriggerCondition, TriggerListener } from '../model/types'
import { firedTriggerIds, isSentByEnemy, isSentByObject, listenedTriggerIds, unusedTriggerId, withTriggerIds } from '../model/triggerIds'
import { ctrlSx, sectionLabelSx } from './objectInspectorStyles'
import { SendsTriggerSection } from './SendsTriggerSection'

const CONDITION_LABELS: Record<TriggerCondition, string> = {
  on_pushed: 'On pushed',
  on_touched: 'On touched',
  on_interact: 'On interact',
  on_state_change: 'On state change',
}

const hintSx = { fontSize: 12, color: '#8f9baa' }

type ObjectTriggerControlsProps = {
  objectId: string
  draft: ObjectInstanceProperties
  mapObjects: MapObject[]
  mapEvents: MapEvent[]
  mapEnemies: PlacedEnemy[]
  isPushable: boolean
  /** Empty for an object without states. */
  stateDefs: ObjectStateDef[]
  /** Whether a transition of the object starts "On trigger". */
  hasTriggerTransitions: boolean
  /** Receives the complete next draft. */
  onChange: (next: ObjectInstanceProperties) => void
}

/** The sections "Sends trigger" and "Listens to trigger" of the object inspector. */
export function ObjectTriggerControls({ objectId, draft, mapObjects, mapEvents, mapEnemies, isPushable, stateDefs, hasTriggerTransitions, onChange }: ObjectTriggerControlsProps) {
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
      <SendsTriggerSection
        triggerId={draft.emitter?.triggerId ?? null}
        isTaken={draft.emitter !== undefined && draft.emitter !== null && (
          isSentByObject(draft.emitter.triggerId, mapObjects, objectId) || isSentByEnemy(draft.emitter.triggerId, mapEnemies)
        )}
        onSwitch={(isOn) => {
          if (isOn) {
            const nextId = unusedTriggerId(mapObjects, mapEvents, mapEnemies)
            onChange({ ...draft, emitter: { triggerId: nextId, condition: offeredConditions[0] } })
          } else {
            const rest = { ...draft }
            delete rest.emitter
            onChange(rest as ObjectInstanceProperties)
          }
        }}
        onChangeId={(triggerId) => onChange({ ...draft, emitter: { ...draft.emitter!, triggerId } })}
      >
        {shownConditions.length > 1 ? (
          <FormControl size="small" fullWidth sx={ctrlSx}>
            <InputLabel>Condition</InputLabel>
            <Select
              label="Condition"
              value={draft.emitter?.condition ?? ''}
              onChange={(event) => onChange({ ...draft, emitter: { ...draft.emitter!, condition: event.target.value as TriggerCondition } })}
            >
              {shownConditions.map((condition) => <MenuItem key={condition} value={condition}>{CONDITION_LABELS[condition]}</MenuItem>)}
            </Select>
          </FormControl>
        ) : (
          <Typography sx={hintSx}>Sent each time the state changes.</Typography>
        )}
      </SendsTriggerSection>

      <ListenerSection
        listener={draft.listener}
        availableTriggerIds={firedTriggerIds(mapObjects.filter((object) => object.id !== objectId), mapEvents, mapEnemies)}
        stateDefs={stateDefs}
        hasTriggerTransitions={hasTriggerTransitions}
        onChange={(listener) => {
          const next = { ...draft, listener }
          if (!listener) delete next.listener
          onChange(next)
        }}
      />
    </>
  )
}

/** Values of the reaction that are no state ID. */
const NO_TARGET = ''
const SPAWN = '$spawn'

type ListenerSectionProps = Pick<ObjectTriggerControlsProps, 'stateDefs' | 'hasTriggerTransitions'> & {
  listener: TriggerListener | undefined
  availableTriggerIds: string[]
  onChange: (listener: TriggerListener | undefined) => void
}

function ListenerSection({ listener, availableTriggerIds, stateDefs, hasTriggerTransitions, onChange }: ListenerSectionProps) {
  const hasStates = stateDefs.length > 0
  const triggerIds = listenedTriggerIds(listener)
  const missingIds = triggerIds.filter((id) => !availableTriggerIds.includes(id))

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
        <Typography sx={sectionLabelSx}>Listens to trigger</Typography>
        <Switch
          size="small"
          checked={Boolean(listener)}
          onChange={({ target }) => onChange(target.checked ? { triggerId: availableTriggerIds[0] ?? '', ...(!hasStates && { spawns: true }) } : undefined)}
          slotProps={{ input: { 'aria-label': 'Listens to trigger' } }}
        />
      </Box>
      {listener ? (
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
              // At least one ID stays. The switch above removes the listener.
              onChange={({ target }) => { if (Array.isArray(target.value) && target.value.length > 0) onChange(withTriggerIds(listener, target.value)) }}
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
          <FormControl size="small" fullWidth sx={ctrlSx}>
            <InputLabel shrink>Reaction</InputLabel>
            <Select
              label="Reaction"
              notched
              displayEmpty
              value={listener.spawns ? SPAWN : listener.targetStateId ?? NO_TARGET}
              onChange={({ target }) => onChange({
                ...listener,
                spawns: target.value === SPAWN || undefined,
                targetStateId: target.value === SPAWN || target.value === NO_TARGET ? undefined : target.value,
              })}
            >
              {hasStates ? <MenuItem value={NO_TARGET}>Follow the transitions</MenuItem> : null}
              {/* Before objects could spawn, this was the effect without states. It is shown until it is changed. */}
              {!hasStates && !listener.spawns ? <MenuItem value={listener.targetStateId ?? NO_TARGET}>Become passable</MenuItem> : null}
              {stateDefs.map(({ id, name }) => <MenuItem key={id} value={id}>{`Change to ${name}`}</MenuItem>)}
              <MenuItem value={SPAWN}>Spawn</MenuItem>
            </Select>
          </FormControl>
          {listener.spawns ? <Typography sx={hintSx}>The object is not in the game before that.</Typography> : null}
          {hasStates && !listener.spawns && !listener.targetStateId && !hasTriggerTransitions ? (
            <Typography sx={hintSx}>No transition starts "On trigger". Set one above, or choose another reaction.</Typography>
          ) : null}
        </>
      ) : null}
    </Box>
  )
}
