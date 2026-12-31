import { useMemo, useState } from 'react'
import { heldArtProblem } from '../../model/actionDrawing'
import type { ContactAreas } from '../../model/contactAreas'
import { deletedContactSteps } from '../../model/equipment'
import { type ActionResult, resolveAction } from '../../model/itemActions'
import type { ItemProblem } from '../../model/itemLinks'
import type { Facing, PlacedPart } from '../../model/spriteActions'
import { idlePose } from '../../model/spriteAnimation'
import { actionSpriteIds, stateSpriteIds, stepArt } from '../../model/spriteParts'
import { useActorImages } from '../../sprites/hooks/useActorImages'
import { useStepPlayer } from '../../sprites/hooks/useStepPlayer'
import { linkedSide } from '../../sprites/model/actionDraft'
import type { SpriteOption } from './types'

/** What an action of the sprite does. */
export type PreviewedAction = {
  /** Undefined if none is chosen. */
  spriteActionId: string | undefined
  contactAreas: ContactAreas
}

type Options = {
  /** Null if there is nothing to show. */
  action: PreviewedAction | null
  sprite: SpriteOption
  sprites: SpriteOption[]
  /** Other actions of the sprite whose art is shown too. */
  otherActionIds?: string[]
}

const NO_IDS: string[] = []

/** The shown direction and step of an action. The preview and the inspector use the same ones. */
export function useActionPreview({ action, sprite, sprites, otherActionIds = NO_IDS }: Options) {
  const [facing, setFacing] = useState<Facing>('down')
  const [selectedIndex, setSelectedIndex] = useState(0)

  const { baseFrameWidth, baseFrameHeight, actions, imageUrl, blockedColors, states } = sprite.sprite
  const baseFrame = useMemo(() => ({ width: baseFrameWidth, height: baseFrameHeight }), [baseFrameWidth, baseFrameHeight])
  const spriteActionId = action?.spriteActionId
  const contactAreas = action?.contactAreas ?? null
  const resolved = useMemo((): ActionResult | null => (
    spriteActionId !== undefined && contactAreas
      // Only the areas matter here, not what a contact does.
      ? resolveAction({ type: 'directional_contact', contactTag: '', damage: 0, contactAreas }, spriteActionId, { baseFrame, actions }, facing)
      : null
  ), [actions, baseFrame, contactAreas, facing, spriteActionId])
  const steps = useMemo(() => (resolved?.ok ? resolved.action.steps : []), [resolved])

  const usedAction = actions.find(({ id }) => id === spriteActionId) ?? null
  const shownActions = useMemo(() => actions.filter(({ id }) => id === spriteActionId || otherActionIds.includes(id)), [actions, otherActionIds, spriteActionId])
  const heldSprites = useMemo(() => sprites.map((option) => option.sprite), [sprites])
  const partSpriteIds = useMemo(() => [...stateSpriteIds(states), ...actionSpriteIds(shownActions)], [shownActions, states])
  const images = useActorImages(imageUrl, blockedColors, partSpriteIds, heldSprites)
  const idle = useMemo(() => idlePose({ states, baseFrameWidth, baseFrameHeight }, facing), [baseFrameHeight, baseFrameWidth, facing, states])

  const player = useStepPlayer(steps)
  const shownIndex = player.index ?? Math.max(0, Math.min(selectedIndex, steps.length - 1))

  const hasLostArt = steps.flatMap(stepArt<PlacedPart>).some((held) => (
    (held.spriteId !== null && !sprites.some(({ id }) => id === held.spriteId)) || (images !== null && heldArtProblem(held, images, baseFrame) === 'outside_image')
  ))
  const lostSteps = contactAreas && usedAction ? deletedContactSteps({ behavior: { contactAreas } }, usedAction) : []
  const problem = ((): Exclude<ItemProblem, 'missing_action_set'> | null => {
    if (!action) return null
    if (!resolved) return 'missing_binding'
    if (!resolved.ok) return resolved.problem
    if (hasLostArt) return 'missing_held_art'
    return lostSteps.length > 0 ? 'lost_contact_areas' : null
  })()

  const showStep = (index: number) => {
    player.stop()
    setSelectedIndex(index)
  }
  return {
    facing, contactAreas, usedAction, baseFrame, steps, shownIndex, problem,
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

/** What the preview and the inspector need. Problems have different words for items and attacks. */
export type ActionPreviewState = Omit<ReturnType<typeof useActionPreview>, 'problem'>
