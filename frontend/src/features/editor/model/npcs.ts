import { eventActivation } from './eventActivation'
import { findOrigin, resolveInheritedMap } from './phases'
import type { PlacementList } from './placements'
import { STANDARD_PHASE_NAME, type StoryPhase } from './story'
import type { GameMap, MapEvent, PlacedNpc } from './types'

export const npcList: PlacementList<PlacedNpc> = {
  of: (map) => map.npcs,
  replaceIn: (map, npcs) => ({ ...map, npcs }),
}

/**
 * The upper left corner of a frame in pixels of the map, relative to the cell of the NPC. The feet stand on the lower
 * edge of the cell, in the middle. A taller sprite reaches into the cells above. The editor and the game use the same place.
 */
export function npcFrameOffset(frame: { width: number; height: number }, { tileWidth, tileHeight }: Pick<GameMap, 'tileWidth' | 'tileHeight'>) {
  return { x: Math.round((tileWidth - frame.width) / 2), y: tileHeight - frame.height }
}

/** An NPC says only messages that run with the action key. */
export const canBeSpoken = ({ type, properties }: MapEvent) => type === 'message' && eventActivation(properties) === 'on_interact'

/** What the NPC says when the player talks to it, wherever the event was placed. Null without a usable link. */
export function npcMessage({ messageId }: PlacedNpc, events: MapEvent[]): MapEvent | null {
  return events.find((event) => event.id === messageId && canBeSpoken(event)) ?? null
}

/** Written for an NPC in a named phase. It never becomes a sign, also if nobody says it any more. */
export const isOnlySpoken = (event: MapEvent) => event.properties.onlySpoken === true && canBeSpoken(event)

type MessageLink = { phaseId: string | null; npcId: string; messageId: number }

/** Every place where the map stores a link to a message. Phases that only inherit one are left out. */
function messageLinks({ npcs, phases }: Pick<GameMap, 'npcs' | 'phases'>): MessageLink[] {
  const linksOf = (phaseId: string | null, placed: Array<{ id: string; messageId?: unknown }>) => placed.flatMap(({ id, messageId }) => (
    typeof messageId === 'number' ? [{ phaseId, npcId: id, messageId }] : []
  ))
  return [
    ...linksOf(null, npcs ?? []),
    ...(phases ?? []).flatMap((phase) => linksOf(phase.phaseId, [
      ...phase.npcs.added, ...phase.npcs.changed.map(({ id, fields }) => ({ id, messageId: fields.messageId })),
    ])),
  ]
}

/** The messages that NPCs say in any phase. `map` has the edits of all phases and is not resolved. */
export const spokenMessageIds = (map: Pick<GameMap, 'npcs' | 'phases'>): Set<number> => new Set(messageLinks(map).map(({ messageId }) => messageId))

/** Whether an edit of the message changes only what this NPC says from the phase on. */
export function isOwnMessage(map: GameMap, phaseId: string, npcId: string, messageId: number): boolean {
  const links = messageLinks(map).filter((link) => link.messageId === messageId)
  return links.length === 1 && links[0].phaseId === phaseId && links[0].npcId === npcId
}

type InheritedConversation = {
  /** Where it was decided last. */
  phaseName: string
  messageId: number | null
  /** Whether the phase has another conversation instead. */
  isReplaced: boolean
}

/** What the phase gets from the ones before. Null for an NPC that it adds itself. */
export function inheritedConversation(map: GameMap, phases: StoryPhase[], phaseId: string, npcId: string): InheritedConversation | null {
  const inherited = resolveInheritedMap(map, phases, phaseId).npcs.find(({ id }) => id === npcId)
  if (!inherited) return null
  const decides = ({ id }: StoryPhase) => {
    const { status, fields } = findOrigin(map, phases, id, 'npcs', npcId)
    return status === 'added' || fields.includes('messageId')
  }
  const index = phases.findIndex(({ id }) => id === phaseId)
  return {
    phaseName: phases.slice(0, index).findLast(decides)?.name ?? STANDARD_PHASE_NAME,
    messageId: inherited.messageId ?? null,
    isReplaced: decides(phases[index]),
  }
}

/** The events that run at their own cell. The others are said by an NPC, in this phase or another one. */
export function eventsWithoutSpeaker(events: MapEvent[], spokenIds: ReadonlySet<number>): MapEvent[] {
  return events.filter((event) => !canBeSpoken(event) || (!spokenIds.has(event.id) && !isOnlySpoken(event)))
}
