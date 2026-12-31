import { PlacementHelp } from '../components/PlacementHelp'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import { Box, Button, MenuItem, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import { InspectorGroup } from '../components/InspectorGroup'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { EventTypeIcon } from '../components/EventTypeIcon'
import { IconLabel } from '../components/IconLabel'
import type { ProjectItems } from '../components/ItemIdField'
import type { PhaseEditing } from '../components/PhaseChanges'
import { MessageFields, messageLabel, messageText, OneTimeFields } from '../events'
import { canBeSpoken, inheritedConversation, isOwnMessage, npcMessage } from '../model/npcs'
import type { StoryPhase } from '../model/story'
import type { GameMap, MapEvent, PlacedNpc } from '../model/types'
import type { NpcEditing } from './types'

const NONE = 'none'
const NEW = 'new'
const INHERITED = 'inherited'

export type NpcConversationProps = {
  npc: PlacedNpc
  /** All NPCs of the map. */
  npcs: PlacedNpc[]
  /** All events of the map. */
  events: MapEvent[]
  maps: GameMap[]
  projectItems: ProjectItems
  storyPhases: StoryPhase[]
  /** Null in the built-in phase. */
  phaseEditing: PhaseEditing | null
  areEventsLoaded: NpcEditing['areEventsLoaded']
  onCreateMessage: NpcEditing['onCreateMessage']
  onUpdate: NpcEditing['onUpdate']
  onUpdateEvent: (event: MapEvent, properties: Record<string, unknown>) => void
}

/**
 * Chooses the message that the NPC says, and edits it. Without one, the NPC is silent. The messages themselves are never
 * deleted here. A named phase edits only a message of its own, so that earlier phases and other NPCs keep their lines.
 */
export function NpcConversation({ npc, npcs, events, maps, projectItems, storyPhases, phaseEditing, areEventsLoaded, onCreateMessage, onUpdate, onUpdateEvent }: NpcConversationProps) {
  const [isOpen, setOpen] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  /** The event list is loaded again after the creation. */
  const [createdId, setCreatedId] = useState<number | null>(null)
  const { messageId } = npc
  const message = npcMessage(npc, events)
  const linked = events.find(({ id }) => id === messageId) ?? null
  const isLoading = isCreating || (messageId != null && !linked && (!areEventsLoaded || messageId === createdId))
  const problem = messageId == null || isLoading || message ? null
    : linked ? 'The message does not run with the action key, so the NPC is silent. Change it in the tab Events, or choose another one.'
      : 'The message was deleted, so the NPC is silent. Choose another one.'
  const inherited = phaseEditing && inheritedConversation(phaseEditing.map, phaseEditing.phases, phaseEditing.phase.id, npc.id)
  const isInherited = inherited != null && !inherited.isReplaced
  const canEdit = message !== null && (!phaseEditing || isOwnMessage(phaseEditing.map, phaseEditing.phase.id, npc.id, message.id))
  const speakers = message && !phaseEditing ? npcs.filter((other) => other.messageId === messageId).length : 0

  const choose = (choice: string) => {
    if (choice === NEW) {
      void create(null)
    } else {
      // A phase does not store a value that is the inherited one.
      onUpdate(npc.id, { messageId: choice === INHERITED ? inherited?.messageId ?? null : choice === NONE ? null : Number(choice) })
    }
  }

  const create = async (copied: MapEvent | null) => {
    setIsCreating(true)
    const id = await onCreateMessage(npc, copied)
    setIsCreating(false)
    if (id === null) return
    setCreatedId(id)
    onUpdate(npc.id, { messageId: id })
  }

  return (
    <InspectorGroup
      title="Conversation" isOpen={isOpen} onToggle={() => setOpen(!isOpen)}
      summary={message ? messageLabel(message) : isLoading ? 'Loading…' : problem ? 'Unavailable' : 'Nothing'}
      problem={problem ? 'repair' : null}
    >
      <TextField
        select fullWidth label="Says" value={isCreating ? NEW : isInherited ? INHERITED : messageId ?? NONE} disabled={isLoading} error={!!problem}
        helperText={problem ?? (speakers > 1 ? `${speakers} NPCs say this message. Changes apply to all of them.` : undefined)}
        onChange={({ target }) => choose(String(target.value))}
      >
        {inherited && <MenuItem value={INHERITED}>As in {inherited.phaseName}</MenuItem>}
        <MenuItem value={NONE}>Nothing</MenuItem>
        {messageId != null && !message && <MenuItem value={messageId}>{isLoading ? 'Loading…' : linked ? <MessageOption message={linked} /> : 'Missing message'}</MenuItem>}
        {events.filter(canBeSpoken).map((event) => <MenuItem key={event.id} value={event.id}><MessageOption message={event} /></MenuItem>)}
        <MenuItem value={NEW}>New message</MenuItem>
      </TextField>
      {!message && !isLoading && (
        <Button
          disableFocusRipple startIcon={<AddIcon />} onClick={() => void create(null)}
          sx={{ ...dialogSecondaryButtonSx, '&.Mui-focusVisible': { outline: '2px solid #5d9eff' } }}
        >
          New message
        </Button>
      )}
      {message && phaseEditing && !canEdit && !isCreating && (
        <Box role="group" aria-label="Shared message" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography sx={{ fontSize: 14, overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{messageText(message).trim() || 'Empty message'}</Typography>
          <PlacementHelp label="editing this message" detail={`${isInherited ? `Inherited from ${inherited.phaseName}.` : 'Other NPCs or phases use this message too.'} Editing makes a copy for ${phaseEditing.phase.name}, which later phases inherit.`}>
            <Button startIcon={<EditIcon sx={{ fontSize: 16 }} />} onClick={() => void create(message)} fullWidth sx={{ ...dialogSecondaryButtonSx, height: 'auto', minHeight: 36, overflowWrap: 'anywhere' }}>
              Edit in {phaseEditing.phase.name}
            </Button>
          </PlacementHelp>
        </Box>
      )}
      {message && canEdit && (
        <>
          <MessageFields key={message.id} event={message} mapEvents={events} maps={maps} projectItems={projectItems} storyPhases={storyPhases} onChange={(properties) => onUpdateEvent(message, properties)} />
          <OneTimeFields properties={message.properties} onChange={(properties) => onUpdateEvent(message, properties)} />
        </>
      )}
    </InspectorGroup>
  )
}

const MessageOption = ({ message }: { message: MapEvent }) => <IconLabel icon={<EventTypeIcon type={message.type} />}>{messageLabel(message)}</IconLabel>
