import { PlacementHelp } from '../components/PlacementHelp'
import { Box, FormControlLabel, MenuItem, Switch, TextField, Typography } from '@mui/material'
import { AdvanceStoryFields } from './AdvanceStoryFields'
import { WarpEditor } from './WarpEditor'
import type { WarpDestination } from '../model/warp'
import { canBeSpoken, isOnlySpoken, npcMessage } from '../model/npcs'
import type { StoryPhase } from '../model/story'
import type { MapEvent, GameMap, MapGroup, Tileset } from '../model/types'
import { ItemTypeLabel } from '../components/GameItemIcon'
import { ItemIdField, type ProjectItems } from '../components/ItemIdField'
import { type EventActivation, eventActivation, eventTriggerIds } from '../model/eventActivation'
import { GAMEPLAY_ITEM_OPTIONS, itemHasAmount, itemKind } from '../model/gameplayItems'
import { firedTriggerIds, withTriggerIds } from '../model/triggerIds'
import { TriggerIdsField } from '../objects'
import { MessageFields } from './MessageFields'
import { OneTimeFields } from './OneTimeFields'
import { SoundEventFields } from './SoundEventFields'
import { ACTIVATIONS, activationsFor, tileText } from './warpTexts'

type EventInteractionKind = 'none' | 'item' | 'trigger'

type EventInstanceEditorProps = {
  event: MapEvent
  /** All events of the map. */
  mapEvents: MapEvent[]
  /** The messages that NPCs of the map say in any phase. */
  spokenIds: ReadonlySet<number>
  mapGroups: MapGroup[]
  maps: GameMap[]
  tilesets: Tileset[]
  projectItems: ProjectItems
  storyPhases: StoryPhase[]
  /** Null while its tile is in view. */
  position: string | null
  onUpdate: (event: MapEvent, properties: Record<string, unknown>) => void
}

/** Edits the properties of one event. */
export function EventInstanceEditor({ event, mapEvents, spokenIds, mapGroups, maps, tilesets, projectItems, storyPhases, position, onUpdate }: EventInstanceEditorProps) {
  const draft = normalizeProperties(event.properties)
  const map = maps.find(({ id }) => id === event.mapId)
  const availableTriggerIds = firedTriggerIds(map?.objects ?? [], mapEvents.filter(({ id }) => id !== event.id), map?.enemies ?? [])
  const isMessage = event.type === 'message'
  const isSound = event.type === 'sound'
  const isStory = event.type === 'advance_story'
  const speaker = map?.npcs?.find((npc) => npcMessage(npc, [event]))
  const speakerText = speaker ? `The NPC at ${tileText(speaker)} says this message, so it cannot be read here.`
    : spokenIds.has(event.id) && canBeSpoken(event) ? 'An NPC says this message in another phase, so it cannot be read here.'
      : isOnlySpoken(event) ? 'This message was written for an NPC. No NPC says it now, so the game does not show it.' : null
  const interaction = draft.interaction
  const interactionKind: EventInteractionKind = interaction?.type ?? 'none'
  const itemType = String(interaction?.itemType ?? 'small_key')
  const required = { itemType, itemId: interaction?.itemId ? String(interaction.itemId) : undefined }
  const hasInteraction = event.type !== 'game_end' && !isMessage && !isSound && !isStory && (event.type !== 'checkpoint' || interactionKind !== 'none')
  const interactionFields = (
    <>
      <TextField select label="Interaction" fullWidth value={interactionKind} onChange={(event) => setInteractionKind(event.target.value as EventInteractionKind)}>
        <MenuItem value="none">None</MenuItem>
        <MenuItem value="item">Item</MenuItem>
        <MenuItem value="trigger">Trigger</MenuItem>
      </TextField>

      {interactionKind === 'item' ? (
        <>
          <TextField select label="Required item" fullWidth value={itemKind(required, projectItems.items)} onChange={(event) => updateInteraction({ itemType: event.target.value, itemId: undefined })}>
            {GAMEPLAY_ITEM_OPTIONS.map((option) => (
              <MenuItem key={option.value} value={option.value}><ItemTypeLabel option={option} /></MenuItem>
            ))}
          </TextField>
          {itemHasAmount(itemType) ? (
            <TextField
              type="number"
              label={itemType === 'rupee' ? 'Amount' : 'Count'}
              value={Number(interaction?.amount ?? 1)}
              onChange={(event) => updateInteraction({ amount: Math.max(1, Number(event.target.value) || 1) })}
            />
          ) : null}
          <ItemIdField value={required} projectItems={projectItems} onChange={updateInteraction} />
          <FormControlLabel
            control={<Switch checked={interaction?.consume !== false} onChange={(event) => updateInteraction({ consume: event.target.checked })} />}
            label="Consume item"
          />
          <TextField label="Fire trigger ID" value={String(interaction?.triggerId ?? '')} onChange={(event) => updateInteraction({ triggerId: event.target.value })} />
        </>
      ) : null}

      {interactionKind === 'trigger' ? (
        <TextField label="Fire trigger ID" value={String(interaction?.triggerId ?? '')} onChange={(event) => updateInteraction({ triggerId: event.target.value })} />
      ) : null}
    </>
  )
  const activationFields = (
    <>
      <PlacementHelp label="checkpoints" detail={event.type === 'checkpoint' && interactionKind === 'none' ? 'Respawn here until another checkpoint is activated or the run ends.' : undefined}>
        <TextField
          select label="Runs" fullWidth value={eventActivation(draft)} onChange={(event) => setActivation(event.target.value as EventActivation)}
          slotProps={{ select: { renderValue: (activation) => ACTIVATIONS.find(({ value }) => value === activation)?.shortLabel } }}
        >
          {activationsFor(event.type).map(({ value, label }) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
        </TextField>
      </PlacementHelp>
      {eventActivation(draft) === 'on_trigger' ? (
        <TriggerIdsField
          triggerIds={eventTriggerIds(draft)}
          availableTriggerIds={availableTriggerIds}
          onChange={setTriggerIds}
        />
      ) : null}
      {event.type !== 'game_end' && !isStory && <OneTimeFields properties={draft} onChange={(properties) => updateProperties({ ...draft, ...properties })} />}
    </>
  )

  if (event.type === 'warp') {
    return (
      <WarpEditor
        event={event} mapGroups={mapGroups} maps={maps} tilesets={tilesets} position={position} availableTriggerIds={availableTriggerIds}
        interaction={<>{interactionFields}{interactionKind !== 'none' && activationFields}</>}
        onChangeDestination={setDestination}
        onChangeActivation={setActivation}
        onChangeTriggerIds={setTriggerIds}
        onChange={(changes) => updateProperties({ ...draft, ...changes })}
      />
    )
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
      <Box>
        <Typography sx={{ fontSize: 14, fontWeight: 650, color: '#d6dee8' }}>{event.name}</Typography>
        {position && <Typography sx={{ fontSize: 11, color: '#667383' }}>{position}</Typography>}
      </Box>

      {event.type === 'game_end' && (
        <TextField label="Victory message" multiline minRows={2} maxRows={6}
          value={typeof draft.victoryMessage === 'string' ? draft.victoryMessage : ''}
          placeholder="You won!"
          onChange={event => updateProperties({ ...draft, victoryMessage: event.target.value })} />
      )}

      {speakerText && <Typography variant="caption" color="text.secondary">{speakerText}</Typography>}

      {isMessage && <MessageFields event={event} mapEvents={mapEvents} maps={maps} projectItems={projectItems} storyPhases={storyPhases} onChange={(properties) => onUpdate(event, properties)} />}

      {isSound && map && <SoundEventFields projectId={map.projectId} properties={draft} onChange={(sound) => updateProperties({ ...draft, sound })} />}

      {isStory && <AdvanceStoryFields properties={draft} storyPhases={storyPhases} onChange={(fromPhase) => updateProperties({ ...draft, fromPhase })} />}

      {hasInteraction && interactionFields}
      {(event.type === 'game_end' || isMessage || isSound || isStory || event.type === 'checkpoint' || interactionKind !== 'none') && activationFields}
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

  function setTriggerIds(ids: string[]) {
    updateProperties({ ...draft, listener: withTriggerIds({ triggerId: '' }, ids) })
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
