import type { Rect } from '../../model/itemActions'
import type { CollisionBox } from '../../model/types'
import { facingLabel } from '../../sprites/model/actionDraft'
import { ActionPreviewPanel } from '../actor-settings/ActionPreviewPanel'
import type { SpriteOption } from '../actor-settings/types'
import { itemProblemText } from './itemProblemText'
import type { ItemPreviewState } from './useItemPreview'

type ItemPreviewPanelProps = {
  preview: ItemPreviewState
  sprite: SpriteOption
  collisionBox: CollisionBox
  /** Shown instead of a problem while there is no item. */
  emptyText: string
  onEditSprite: () => void
  /** Makes the contact area movable and resizable. */
  onChangeArea?: (area: Rect) => void
  /** Whether the inspector says what to do about areas without a step. */
  hidesLostAreas?: boolean
}

/** Shows what an item does, or why it does nothing. */
export function ItemPreviewPanel({ preview, sprite, emptyText, hidesLostAreas = false, ...props }: ItemPreviewPanelProps) {
  const problem = preview.problem === 'lost_contact_areas' && hidesLostAreas ? null : preview.problem
  const text = preview.item ? problem && itemProblemText(problem, sprite.name, facingLabel(preview.facing)) : emptyText
  const isSpriteToBlame = problem === 'missing_sequence' || problem === 'broken_mirror' || problem === 'missing_held_art'
    || (problem !== null && problem !== 'missing_action_set' && sprite.sprite.actions.length === 0)
  return (
    <ActionPreviewPanel
      {...props} preview={preview}
      message={text ? { text, isWarning: problem !== null && problem !== 'missing_action_set', isSpriteToBlame } : null}
    />
  )
}
