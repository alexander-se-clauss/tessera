import { Box, MenuItem, TextField } from '@mui/material'
import { useState } from 'react'
import { EventTypeIcon } from '../components/EventTypeIcon'
import { IconLabel } from '../components/IconLabel'
import type { ProjectItems } from '../components/ItemIdField'
import { MessageFields, messageLabel, OneTimeFields } from '../events'
import { canBeSpoken, npcMessage } from '../model/npcs'
import type { StoryPhase } from '../model/story'
import type { GameMap, MapEvent, PlacedNpc } from '../model/types'
import type { NpcEditing } from './types'

const NONE = 'none'
const NEW = 'new'

export type NpcConversationProps = {
  npc: PlacedNpc
  /** All NPCs of the map. */
  npcs: PlacedNpc[]
  /** All events of the map. */
  events: MapEvent[]
  maps: GameMap[]
  projectItems: ProjectItems
  storyPhases: StoryPhase[]
  areEventsLoaded: NpcEditing['areEventsLoaded']
  onCreateMessage: NpcEditing['onCreateMessage']
  onUpdate: NpcEditing['onUpdate']
  onUpdateEvent: (event: MapEvent, properties: Record<string, unknown>) => void
}

/** Chooses the message that the NPC says, and edits it. Without one, the NPC is silent. The messages themselves are never deleted here. */
export function NpcConversation({ npc, npcs, events, maps, projectItems, storyPhases, areEventsLoaded, onCreateMessage, onUpdate, onUpdateEvent }: NpcConversationProps) {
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
  const speakers = message ? npcs.filter((other) => other.messageId === messageId).length : 0

  const choose = async (choice: string) => {
    if (choice !== NEW) {
      onUpdate(npc.id, { messageId: choice === NONE ? null : Number(choice) })
      return
    }
    setIsCreating(true)
    const id = await onCreateMessage(npc)
    setIsCreating(false)
    if (id === null) return
    setCreatedId(id)
    onUpdate(npc.id, { messageId: id })
  }

  return (
    <Box role="group" aria-label="Conversation" sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mt: 1.5 }}>
      <TextField
        select fullWidth label="Says" value={isCreating ? NEW : messageId ?? NONE} disabled={isLoading} error={!!problem}
        helperText={problem ?? (speakers > 1 ? `${speakers} NPCs say this message. Changes apply to all of them.` : undefined)}
        onChange={({ target }) => void choose(String(target.value))}
      >
        <MenuItem value={NONE}>Nothing</MenuItem>
        {messageId != null && !message && <MenuItem value={messageId}>{isLoading ? 'Loading…' : linked ? <MessageOption message={linked} /> : 'Missing message'}</MenuItem>}
        {events.filter(canBeSpoken).map((event) => <MenuItem key={event.id} value={event.id}><MessageOption message={event} /></MenuItem>)}
        <MenuItem value={NEW}>New message</MenuItem>
      </TextField>
      {message && (
        <>
          <MessageFields key={message.id} event={message} mapEvents={events} maps={maps} projectItems={projectItems} storyPhases={storyPhases} onChange={(properties) => onUpdateEvent(message, properties)} />
          <OneTimeFields properties={message.properties} onChange={(properties) => onUpdateEvent(message, properties)} />
        </>
      )}
    </Box>
  )
}

const MessageOption = ({ message }: { message: MapEvent }) => <IconLabel icon={<EventTypeIcon type={message.type} />}>{messageLabel(message)}</IconLabel>
