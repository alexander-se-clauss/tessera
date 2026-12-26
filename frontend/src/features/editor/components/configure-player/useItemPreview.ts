import { useMemo, useState } from 'react'
import { heldArtProblem } from '../../model/actionDrawing'
import { deletedContactSteps, type Item } from '../../model/equipment'
import { resolveItemAction } from '../../model/itemActions'
import type { Facing } from '../../model/spriteActions'
import { idlePose } from '../../model/spriteAnimation'
import type { ItemProblem } from '../../model/itemLinks'
import { useActorImages } from '../../sprites/hooks/useActorImages'
import { useStepPlayer } from '../../sprites/hooks/useStepPlayer'
import { linkedSide } from '../../sprites/model/actionDraft'
import type { PlayerDraft } from './playerDraft'
import type { SpriteOption } from '../actor-settings/types'

type Options = {
  /** Null if there is nothing to use. */
  item: Item | null
  draft: Pick<PlayerDraft, 'equipment' | 'loadout'>
  sprite: SpriteOption
  sprites: SpriteOption[]
}

/** The shown direction and step of what an item does. The preview and the inspector use the same ones. */
export function useItemPreview({ item, draft: { equipment, loadout }, sprite, sprites }: Options) {
  const [facing, setFacing] = useState<Facing>('down')
  const [selectedIndex, setSelectedIndex] = useState(0)

  const { baseFrameWidth, baseFrameHeight, actions, imageUrl, blockedColors, states } = sprite.sprite
  const baseFrame = useMemo(() => ({ width: baseFrameWidth, height: baseFrameHeight }), [baseFrameWidth, baseFrameHeight])
  const actionSet = equipment.actionSets.find(({ id }) => id === item?.actionSetId) ?? null
  const resolved = useMemo(
    () => (actionSet ? resolveItemAction(actionSet, { baseFrame, actions, bindings: loadout.actionBindings }, facing) : null),
    [actionSet, actions, baseFrame, facing, loadout.actionBindings],
  )
  const steps = useMemo(() => (resolved?.ok ? resolved.action.steps : []), [resolved])

  const spriteActionId = loadout.actionBindings.find(({ actionSetId }) => actionSetId === actionSet?.id)?.spriteActionId
  const usedActions = useMemo(() => actions.filter(({ id }) => id === spriteActionId), [actions, spriteActionId])
  const usedAction = usedActions[0] ?? null
  const heldSprites = useMemo(() => sprites.map((option) => option.sprite), [sprites])
  const images = useActorImages(imageUrl, blockedColors, usedActions, heldSprites)
  const idle = useMemo(() => idlePose({ states }, facing), [facing, states])

  const player = useStepPlayer(steps)
  const shownIndex = player.index ?? Math.max(0, Math.min(selectedIndex, steps.length - 1))

  const hasLostArt = steps.some(({ held }) => held && (
    (held.spriteId !== null && !sprites.some(({ id }) => id === held.spriteId)) || (images !== null && heldArtProblem(held, images, baseFrame) === 'outside_image')
  ))
  const lostSteps = actionSet && usedAction ? deletedContactSteps(actionSet, usedAction) : []
  const problem = ((): ItemProblem | null => {
    if (!item) return null
    if (!resolved?.ok) return resolved?.problem ?? 'missing_action_set'
    if (hasLostArt) return 'missing_held_art'
    return lostSteps.length > 0 ? 'lost_contact_areas' : null
  })()

  const showStep = (index: number) => {
    player.stop()
    setSelectedIndex(index)
  }
  return {
    item, facing, actionSet, usedAction, baseFrame, steps, shownIndex, problem,
    step: steps[shownIndex] ?? null,
    scene: { images, idle, baseFrame },
    /** Steps with a contact area that the animation does not have any more. */
    lostSteps,
    mirroredSide: usedAction ? linkedSide(usedAction, facing) : null,
    isPlaying: player.isPlaying,
    togglePlay: player.isPlaying ? player.stop : player.play,
    showStep,
    /** Stops the animation at the shown step, so that a change belongs to it. */
    holdStep: () => showStep(shownIndex),
    showFacing: (side: Facing) => {
      showStep(0)
      setFacing(side)
    },
  }
}

export type ItemPreviewState = ReturnType<typeof useItemPreview>
