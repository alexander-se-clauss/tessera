import { Box, FormControl, FormControlLabel, InputLabel, MenuItem, Select, Switch, TextField, Typography } from '@mui/material'
import { WarpPicker } from './WarpPicker'
import { returnActivation, warpDestination, type WarpDestination } from '../model/warp'
import type { MapEvent, GameMap, MapGroup, Tileset } from '../model/types'
import { ItemIdField, type ProjectItems } from '../components/ItemIdField'
import { ResetBehaviorField } from '../components/ResetBehaviorField'
import { type EventActivation, eventActivation, eventResetBehavior, eventTriggerIds, isOneTimeEvent } from '../model/eventActivation'
import { GAMEPLAY_ITEM_OPTIONS, itemHasAmount, itemKind } from '../model/gameplayItems'
import { firedTriggerIds, withTriggerIds } from '../model/triggerIds'
import { TriggerIdsField } from '../objects'

type EventInteractionKind = 'none' | 'item' | 'trigger'

type EventInstanceEditorProps = {
  event: MapEvent
  /** All events of the map. */
  mapEvents: MapEvent[]
  mapGroups: MapGroup[]
  maps: GameMap[]
  tilesets: Tileset[]
  projectItems: ProjectItems
  onUpdate: (event: MapEvent, properties: Record<string, unknown>) => void
}

/** Edits the properties of one event. */
export function EventInstanceEditor({ event, mapEvents, mapGroups, maps, tilesets, projectItems, onUpdate }: EventInstanceEditorProps) {
  const draft = normalizeProperties(event.properties)
  const hasDestination = event.type === 'warp' && !!warpDestination(draft.destination)
  const map = maps.find(({ id }) => id === event.mapId)
  const availableTriggerIds = firedTriggerIds(map?.objects ?? [], mapEvents.filter(({ id }) => id !== event.id), map?.enemies ?? [])
  const isMessage = event.type === 'message'
  const interaction = draft.interaction
  const interactionKind: EventInteractionKind = interaction?.type ?? 'none'
  const itemType = String(interaction?.itemType ?? 'small_key')
  const required = { itemType, itemId: interaction?.itemId ? String(interaction.itemId) : undefined }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
      <Box>
        <Typography sx={{ fontSize: 14, fontWeight: 650, color: '#d6dee8' }}>{event.name}</Typography>
        <Typography sx={{ fontSize: 11, color: '#667383', overflowWrap: 'anywhere' }}>
          {event.type === 'warp' && `Source: ${map?.name ?? 'Missing map'} · `}
          <span>col {event.x}, row {event.y}</span>
        </Typography>
      </Box>

      {event.type === 'game_end' && (
        <TextField size="small" label="Victory message" multiline minRows={2} maxRows={6}
          value={typeof draft.victoryMessage === 'string' ? draft.victoryMessage : ''}
          placeholder="You won!"
          onChange={event => updateProperties({ ...draft, victoryMessage: event.target.value })} />
      )}

      {event.type === 'warp' && (
        <WarpPicker key={event.id} sourceId={event.mapId} mapGroups={mapGroups} maps={maps} tilesets={tilesets} value={draft.destination}
          bidirectional={draft.bidirectional === true} returnActivation={returnActivation(draft)} onChange={setDestination} />
      )}

      {event.type === 'checkpoint' && interactionKind === 'none' && (
        <Typography variant="caption" color="text.secondary">
          Respawn here until another checkpoint is activated or the run ends.
        </Typography>
      )}

      {isMessage && (
        <TextField
          size="small"
          label="Text"
          multiline
          minRows={3}
          maxRows={8}
          value={typeof draft.text === 'string' ? draft.text : ''}
          onChange={(event) => updateProperties({ ...draft, text: event.target.value })}
        />
      )}

      {event.type !== 'game_end' && !hasDestination && !isMessage && (event.type !== 'checkpoint' || interactionKind !== 'none') && <>
        <FormControl size="small" fullWidth>
          <InputLabel>Interaction</InputLabel>
          <Select label="Interaction" value={interactionKind} onChange={(event) => setInteractionKind(event.target.value as EventInteractionKind)}>
            <MenuItem value="none">None</MenuItem>
            <MenuItem value="item">Item</MenuItem>
            <MenuItem value="trigger">Trigger</MenuItem>
          </Select>
        </FormControl>

        {interactionKind === 'item' ? (
          <>
            <FormControl size="small" fullWidth>
              <InputLabel>Required item</InputLabel>
              <Select label="Required item" value={itemKind(required, projectItems.items)} onChange={(event) => updateInteraction({ itemType: event.target.value, itemId: undefined })}>
                {GAMEPLAY_ITEM_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                ))}
              </Select>
            </FormControl>
            {itemHasAmount(itemType) ? (
              <TextField
                size="small"
                type="number"
                label={itemType === 'rupee' ? 'Amount' : 'Count'}
                value={Number(interaction?.amount ?? 1)}
                onChange={(event) => updateInteraction({ amount: Math.max(1, Number(event.target.value) || 1) })}
              />
            ) : null}
            <ItemIdField value={required} projectItems={projectItems} onChange={updateInteraction} />
            <FormControlLabel
              control={<Switch size="small" checked={interaction?.consume !== false} onChange={(event) => updateInteraction({ consume: event.target.checked })} />}
              label="Consume item"
              sx={{ '& .MuiFormControlLabel-label': { fontSize: 12, color: '#8f9baa' } }}
            />
            <TextField size="small" label="Fire trigger ID" value={String(interaction?.triggerId ?? '')} onChange={(event) => updateInteraction({ triggerId: event.target.value })} />
          </>
        ) : null}

        {interactionKind === 'trigger' ? (
          <TextField size="small" label="Fire trigger ID" value={String(interaction?.triggerId ?? '')} onChange={(event) => updateInteraction({ triggerId: event.target.value })} />
        ) : null}
      </>}

      {event.type === 'game_end' || hasDestination || isMessage || event.type === 'checkpoint' || interactionKind !== 'none' ? (
        <>
          <FormControl size="small" fullWidth>
            <InputLabel>Runs</InputLabel>
            <Select label="Runs" value={eventActivation(draft)} onChange={(event) => setActivation(event.target.value as EventActivation)}>
              <MenuItem value="on_interact">With the action key</MenuItem>
              <MenuItem value="on_enter">When the player enters the tile</MenuItem>
              <MenuItem value="on_trigger">When it receives a trigger</MenuItem>
            </Select>
          </FormControl>
          {eventActivation(draft) === 'on_trigger' ? (
            <TriggerIdsField
              triggerIds={eventTriggerIds(draft)}
              availableTriggerIds={availableTriggerIds}
              onChange={(ids) => updateProperties({ ...draft, listener: withTriggerIds({ triggerId: '' }, ids) })}
            />
          ) : null}
          {event.type !== 'game_end' && <>
            <FormControlLabel
              control={<Switch size="small" checked={isOneTimeEvent(draft)} onChange={(event) => updateProperties({ ...draft, oneTime: event.target.checked })} />}
              label="Only once"
              sx={{ '& .MuiFormControlLabel-label': { fontSize: 12, color: '#8f9baa' } }}
            />
            {isOneTimeEvent(draft) ? (
              <ResetBehaviorField value={eventResetBehavior(draft)} onChange={(resetBehavior) => updateProperties({ ...draft, resetBehavior })} />
            ) : null}
          </>}
        </>
      ) : null}
    </Box>
  )

  function setDestination(destination: WarpDestination | null, bidirectional: boolean) {
    const next = { ...draft }
    if (destination) {
      next.destination = destination
      next.activation ??= 'on_enter'
    } else {
      delete next.destination
    }
    if (destination && bidirectional) next.bidirectional = true
    else delete next.bidirectional
    updateProperties(next)
  }

  function setActivation(activation: EventActivation) {
    const next: EventPropertiesDraft = { ...draft, activation }
    if (activation === 'on_trigger') next.listener = { triggerId: availableTriggerIds[0] ?? '' }
    else delete next.listener
    updateProperties(next)
  }

  function setInteractionKind(kind: EventInteractionKind) {
    const next = {
      ...draft,
      interaction: kind === 'none'
        ? null
        : {
            type: kind,
            ...(kind === 'item' ? { itemType: 'small_key', amount: 1, consume: true } : {}),
          },
    }
    updateProperties(next)
  }

  function updateInteraction(updates: Record<string, unknown>) {
    if (!draft.interaction) return
    updateProperties({ ...draft, interaction: { ...draft.interaction, ...updates } })
  }

  function updateProperties(next: EventPropertiesDraft) {
    onUpdate(event, serializeProperties(next))
  }
}

type EventPropertiesDraft = Record<string, unknown> & {
  interaction: null | (Record<string, unknown> & { type: EventInteractionKind })
}

function normalizeProperties(properties: Record<string, unknown>): EventPropertiesDraft {
  const interaction = properties.interaction && typeof properties.interaction === 'object'
    ? properties.interaction as EventPropertiesDraft['interaction']
    : null
  return { ...properties, interaction }
}

function serializeProperties(draft: EventPropertiesDraft): Record<string, unknown> {
  if (!draft.interaction) {
    const rest: Record<string, unknown> = { ...draft }
    delete rest.interaction
    return rest
  }
  return draft
}
