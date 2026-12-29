import { allRequests, type DialogExchange } from '../../model/dialog'
import { type ItemRef, itemKind } from '../../model/gameplayItems'
import type { SoundCue } from '../../model/soundCues'
import { normalizeItemType, type Received } from './inventory'

type ItemCue = Extract<SoundCue, 'rupee' | 'heart' | 'item' | 'key' | 'treasure'>

/** From the least to the most important one. */
const IMPORTANCE: ItemCue[] = ['rupee', 'heart', 'item', 'key', 'treasure']

function cueOf({ kind }: Received): ItemCue {
  if (kind === 'rupee' || kind === 'heart') return kind
  if (kind === 'small_key') return 'key'
  return kind === 'custom' ? 'item' : 'treasure'
}

/** One reward has one sound, the one of its most important part. Null if the player has received nothing. */
export function rewardSound(received: Received[]): { cue: ItemCue; itemId: string | null } | null {
  const sounds = received.map((part) => ({ cue: cueOf(part), itemId: part.kind === 'equipment' ? part.itemId : null }))
  return sounds.reduce<(typeof sounds)[number] | null>((best, sound) => (
    best && IMPORTANCE.indexOf(best.cue) >= IMPORTANCE.indexOf(sound.cue) ? best : sound
  ), null)
}

/** The sound for an item that an object or event has used. Null for currency, maps and compasses. */
export function cueOfUse({ itemType, itemId }: ItemRef, projectItems: ReadonlyArray<{ id: string }>): 'unlock' | 'itemUse' | null {
  const item = { itemType: normalizeItemType(itemType), itemId }
  if (item.itemType === 'small_key' || item.itemType === 'boss_key') return 'unlock'
  return hasUseSound(item, projectItems) ? 'itemUse' : null
}

/** Whether it can be heard that the player gives the item away. */
function hasUseSound(item: ItemRef, projectItems: ReadonlyArray<{ id: string }>): boolean {
  const kind = itemKind(item, projectItems)
  return kind === 'equipment' || kind === 'custom'
}

/** What the player gives away in a dialog and can be heard. */
export function handedOver(exchange: DialogExchange, projectItems: ReadonlyArray<{ id: string }>): ItemRef | undefined {
  return allRequests(exchange).find((request) => request.action === 'handover' && hasUseSound(request, projectItems))
}
