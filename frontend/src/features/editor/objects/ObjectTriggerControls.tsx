import { PlacementHelp } from '../components/PlacementHelp'
import { Box, MenuItem, Switch, TextField, Typography } from '@mui/material'
import type { MapEvent, MapObject, ObjectInstanceProperties, ObjectStateDef, PlacedEnemy, Tileset, TriggerCondition, TriggerListener } from '../model/types'
import { firedTriggerIds, isSentByEnemy, isSentByObject, listenedTriggerIds, unusedTriggerId, withTriggerIds } from '../model/triggerIds'
import { IconLabel } from '../components/IconLabel'
import { StatePicture } from '../components/TilePicture'
import { hintSx, sectionLabelSx } from './objectInspectorStyles'
import { SendsTriggerSection } from './SendsTriggerSection'
import { TriggerIdsField } from './TriggerIdsField'

const CONDITION_LABELS: Record<TriggerCondition, string> = {
  on_pushed: 'On pushed',
  on_touched: 'On touched',
  on_interact: 'On interact',
  on_state_change: 'On state change',
  on_collected: 'On loot collected',
}

type ObjectTriggerControlsProps = {
  objectId: string
  draft: ObjectInstanceProperties
  mapObjects: MapObject[]
  mapEvents: MapEvent[]
  mapEnemies: PlacedEnemy[]
  isPushable: boolean
  /** Empty for an object without states. */
  stateDefs: ObjectStateDef[]
  /** The one with the tiles of the states. */
  tileset: Tileset | undefined
  /** Whether a transition of the object starts "On trigger". */
  hasTriggerTransitions: boolean
  /** Receives the complete next draft. */
  onChange: (next: ObjectInstanceProperties) => void
}

/** The sections "Sends trigger" and "Listens to trigger" of the object inspector. */
export function ObjectTriggerControls({ objectId, draft, mapObjects, mapEvents, mapEnemies, isPushable, stateDefs, tileset, hasTriggerTransitions, onChange }: ObjectTriggerControlsProps) {
  const hasStates = stateDefs.length > 0
  // An object with states sends when its state changes. A condition saved before is shown until it is changed.
  const offeredConditions: TriggerCondition[] = [
    ...(hasStates ? ['on_state_change' as const] : [...(isPushable ? ['on_pushed' as const] : []), 'on_touched' as const, 'on_interact' as const]),
    ...(draft.interaction?.type === 'collect' ? ['on_collected' as const] : []),
  ]
  const savedCondition = draft.emitter?.condition
  const isSavedConditionOffered = !savedCondition || offeredConditions.includes(savedCondition)
  const shownConditions = isSavedConditionOffered ? offeredConditions : [savedCondition, ...offeredConditions]

  return (
    <>
      <SendsTriggerSection
        help={shownConditions.length === 1 ? 'Sent each time the state changes.' : undefined}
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
        {shownConditions.length > 1 && (
          <TextField
            select label="Condition" fullWidth
            value={draft.emitter?.condition ?? ''}
            onChange={(event) => onChange({ ...draft, emitter: { ...draft.emitter!, condition: event.target.value as TriggerCondition } })}
          >
            {shownConditions.map((condition) => <MenuItem key={condition} value={condition}>{CONDITION_LABELS[condition]}</MenuItem>)}
          </TextField>
        )}
      </SendsTriggerSection>

      <ListenerSection
        listener={draft.listener}
        availableTriggerIds={firedTriggerIds(mapObjects.filter((object) => object.id !== objectId), mapEvents, mapEnemies)}
        stateDefs={stateDefs}
        tileset={tileset}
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

type ListenerSectionProps = Pick<ObjectTriggerControlsProps, 'stateDefs' | 'tileset' | 'hasTriggerTransitions'> & {
  listener: TriggerListener | undefined
  availableTriggerIds: string[]
  onChange: (listener: TriggerListener | undefined) => void
}

function ListenerSection({ listener, availableTriggerIds, stateDefs, tileset, hasTriggerTransitions, onChange }: ListenerSectionProps) {
  const hasStates = stateDefs.length > 0

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
        <Typography sx={sectionLabelSx}>Listens to trigger</Typography>
        <Switch
          checked={Boolean(listener)}
          onChange={({ target }) => onChange(target.checked ? { triggerId: availableTriggerIds[0] ?? '', ...(!hasStates && { spawns: true }) } : undefined)}
          slotProps={{ input: { 'aria-label': 'Listens to trigger' } }}
        />
      </Box>
      {listener ? (
        <>
          <TriggerIdsField triggerIds={listenedTriggerIds(listener)} availableTriggerIds={availableTriggerIds} onChange={(ids) => onChange(withTriggerIds(listener, ids))} />
          <PlacementHelp label="spawn" detail={listener.spawns ? 'The object is not in the game before that.' : undefined}>
            <TextField
              select label="Reaction" fullWidth
              value={listener.spawns ? SPAWN : listener.targetStateId ?? NO_TARGET}
              onChange={({ target }) => onChange({
                ...listener,
                spawns: target.value === SPAWN || undefined,
                targetStateId: target.value === SPAWN || target.value === NO_TARGET ? undefined : target.value,
              })}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
            >
              {hasStates ? <MenuItem value={NO_TARGET}>Follow the transitions</MenuItem> : null}
              {/* Before objects could spawn, this was the effect without states. It is shown until it is changed. */}
              {!hasStates && !listener.spawns ? <MenuItem value={listener.targetStateId ?? NO_TARGET}>Become passable</MenuItem> : null}
              {stateDefs.map((state) => <MenuItem key={state.id} value={state.id}><IconLabel icon={<StatePicture state={state} tileset={tileset} />} size={20}>{`Change to ${state.name}`}</IconLabel></MenuItem>)}
              <MenuItem value={SPAWN}>Spawn</MenuItem>
            </TextField>
          </PlacementHelp>
          {hasStates && !listener.spawns && !listener.targetStateId && !hasTriggerTransitions ? (
            <Typography sx={hintSx}>No transition starts "On trigger". Set one above, or choose another reaction.</Typography>
          ) : null}
        </>
      ) : null}
    </Box>
  )
}
