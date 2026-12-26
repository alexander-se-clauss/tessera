import type { Item } from '../../model/equipment'
import type { ItemProblem } from '../../model/itemLinks'
import type { SpriteOption } from '../actor-settings/types'
import { useActionPreview } from '../actor-settings/useActionPreview'
import type { PlayerDraft } from './playerDraft'

type Options = {
  /** Null if there is nothing to use. */
  item: Item | null
  draft: Pick<PlayerDraft, 'equipment' | 'loadout'>
  sprite: SpriteOption
  sprites: SpriteOption[]
}

/** The shown direction and step of what an item does. The preview and the inspector use the same ones. */
export function useItemPreview({ item, draft: { equipment, loadout }, sprite, sprites }: Options) {
  const actionSet = equipment.actionSets.find(({ id }) => id === item?.actionSetId) ?? null
  const spriteActionId = loadout.actionBindings.find(({ actionSetId }) => actionSetId === actionSet?.id)?.spriteActionId
  const preview = useActionPreview({ action: actionSet && { spriteActionId, contactAreas: actionSet.behavior.contactAreas }, sprite, sprites })
  const problem: ItemProblem | null = item && !actionSet ? 'missing_action_set' : preview.problem
  return { ...preview, item, actionSet, problem }
}

export type ItemPreviewState = ReturnType<typeof useItemPreview>
