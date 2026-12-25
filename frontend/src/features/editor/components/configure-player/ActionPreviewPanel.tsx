import EditIcon from '@mui/icons-material/Edit'
import { Box, Button, ButtonBase, Typography } from '@mui/material'
import { type ReactNode, useMemo, useState } from 'react'
import { heldArtProblem } from '../../model/actionDrawing'
import { deletedContactSteps, type Item } from '../../model/equipment'
import { type ActionSet, type Rect, resolveItemAction } from '../../model/itemActions'
import { type ItemProblem, mirroredContactAreas, moveContactArea } from '../../model/itemLinks'
import { type Facing, FACINGS } from '../../model/spriteActions'
import { idlePose } from '../../model/spriteAnimation'
import type { CollisionBox } from '../../model/types'
import { ActionGuide } from '../../sprites/components/action/ActionGuide'
import { choiceSx } from '../../sprites/components/action/actionStyles'
import { ActionTimeline } from '../../sprites/components/action/ActionTimeline'
import { useActorImages } from '../../sprites/hooks/useActorImages'
import { useStepPlayer } from '../../sprites/hooks/useStepPlayer'
import { facingLabel, linkedSide } from '../../sprites/model/actionDraft'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { AreaOutline } from './AreaOutline'
import { ContactAreaControls } from './ContactAreaControls'
import { defaultContactArea, setContactArea } from './itemDraft'
import { itemProblemText } from './itemProblemText'
import { LostContactAreas } from './LostContactAreas'
import type { PlayerDraft } from './playerDraft'
import type { SpriteOption } from './types'

const MOVEMENT_COLOR = '#5d9eff'
const CONTACT_COLOR = '#ffb454'

type ActionPreviewPanelProps = {
  /** Null if there is nothing to use. */
  item: Item | null
  draft: Pick<PlayerDraft, 'equipment' | 'loadout'>
  sprite: SpriteOption
  sprites: SpriteOption[]
  collisionBox: CollisionBox
  /** Shown instead of a problem while there is no item. */
  emptyText: string
  onEditSprite: () => void
  /** Without it, the contact areas are only shown. */
  onChangeActionSet?: (actionSetId: string, change: (actionSet: ActionSet) => ActionSet) => void
}

/** Shows what an item does: one direction of its animation, with the box of the movement and the area that hits. */
export function ActionPreviewPanel({ item, draft: { equipment, loadout }, sprite, sprites, collisionBox, emptyText, onEditSprite, onChangeActionSet }: ActionPreviewPanelProps) {
  const [facing, setFacing] = useState<Facing>('down')
  const [selectedIndex, setSelectedIndex] = useState(0)

  const { baseFrameWidth, baseFrameHeight, actions, imageUrl, blockedColors, states } = sprite.sprite
  const baseFrame = useMemo(() => ({ width: baseFrameWidth, height: baseFrameHeight }), [baseFrameWidth, baseFrameHeight])
  const actionSet = equipment.actionSets.find(({ id }) => id === item?.actionSetId)
  const resolved = useMemo(
    () => (actionSet ? resolveItemAction(actionSet, { baseFrame, actions, bindings: loadout.actionBindings }, facing) : null),
    [actionSet, actions, baseFrame, facing, loadout.actionBindings],
  )
  const steps = useMemo(() => (resolved?.ok ? resolved.action.steps : []), [resolved])

  const spriteActionId = loadout.actionBindings.find(({ actionSetId }) => actionSetId === actionSet?.id)?.spriteActionId
  const usedActions = useMemo(() => actions.filter(({ id }) => id === spriteActionId), [actions, spriteActionId])
  const heldSprites = useMemo(() => sprites.map((option) => option.sprite), [sprites])
  const images = useActorImages(imageUrl, blockedColors, usedActions, heldSprites)
  const idle = useMemo(() => idlePose({ states }, facing), [facing, states])

  const player = useStepPlayer(steps)
  const shownIndex = player.index ?? Math.max(0, Math.min(selectedIndex, steps.length - 1))
  const step = steps[shownIndex] ?? null
  const scene = { images, idle, baseFrame }
  const usedAction = usedActions[0]
  const hasLostArt = steps.some(({ held }) => held && (
    (held.spriteId !== null && !sprites.some(({ id }) => id === held.spriteId)) || (images !== null && heldArtProblem(held, images, baseFrame) === 'outside_image')
  ))
  const lostSteps = actionSet && usedAction ? deletedContactSteps(actionSet, usedAction) : []
  const problem = ((): ItemProblem | null => {
    if (!item) return null
    if (!resolved?.ok) return resolved?.problem ?? 'missing_action_set'
    if (hasLostArt) return 'missing_held_art'
    // While the areas can be changed, `LostContactAreas` says it.
    return lostSteps.length > 0 && !onChangeActionSet ? 'lost_contact_areas' : null
  })()

  const mirroredSide = usedAction ? linkedSide(usedAction, facing) : null
  /** An area belongs to the side with the steps, so it cannot be changed on the mirrored one. */
  const changeSet = onChangeActionSet && actionSet ? (change: (current: ActionSet) => ActionSet) => {
    player.stop()
    setSelectedIndex(shownIndex)
    onChangeActionSet(actionSet.id, change)
  } : undefined
  const changeArea = changeSet && step && !mirroredSide ? (area: Rect | null) => changeSet((current) => setContactArea(current, step.id, area)) : undefined
  const copiedAreas = changeArea && actionSet && usedAction ? mirroredContactAreas(actionSet, usedAction, facing, baseFrame) : null
  const showFacing = (side: Facing) => {
    player.stop()
    setSelectedIndex(0)
    setFacing(side)
  }

  const message = item ? problem && itemProblemText(problem, sprite.name, facingLabel(facing)) : emptyText
  const isSpriteToBlame = problem === 'missing_sequence' || problem === 'broken_mirror' || problem === 'missing_held_art' || (problem !== null && problem !== 'missing_action_set' && actions.length === 0)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
        <Box role="group" aria-label="Direction" sx={{ display: 'flex', gap: 0.5 }}>
          {FACINGS.map((side) => (
            <ButtonBase key={side} aria-pressed={facing === side} onClick={() => showFacing(side)} sx={choiceSx(facing === side)}>
              {facingLabel(side)}
            </ButtonBase>
          ))}
        </Box>
        <Box sx={{ display: 'flex', gap: 1.5, ml: 'auto' }}>
          <LegendEntry color={MOVEMENT_COLOR}>Movement</LegendEntry>
          <LegendEntry color={CONTACT_COLOR} isDashed>Contact</LegendEntry>
        </Box>
      </Box>
      <ActionGuide
        {...scene}
        step={step}
        height={240}
        renderOverlay={(zoom) => (
          <>
            <AreaOutline
              label="Movement box" color={MOVEMENT_COLOR} zoom={zoom}
              area={{ x: collisionBox.offsetX ?? 0, y: collisionBox.offsetY ?? 0, width: collisionBox.width, height: collisionBox.height }}
            />
            {step?.contactArea && <AreaOutline label="Contact area" color={CONTACT_COLOR} isDashed zoom={zoom} area={step.contactArea} onChange={changeArea} />}
          </>
        )}
      />
      {message && (
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
          <Typography role="status" sx={{ flex: 1, minWidth: 200, fontSize: 13, lineHeight: 1.5, color: problem && problem !== 'missing_action_set' ? 'warning.main' : 'text.secondary' }}>{message}</Typography>
          {isSpriteToBlame && <Button startIcon={<EditIcon sx={{ fontSize: 16 }} />} onClick={onEditSprite} sx={dialogSecondaryButtonSx}>Edit sprite</Button>}
        </Box>
      )}
      {steps.length > 0 && (
        <ActionTimeline
          {...scene} steps={steps} shownIndex={shownIndex} isPlaying={player.isPlaying}
          onTogglePlay={player.isPlaying ? player.stop : player.play}
          onSelect={(index) => { player.stop(); setSelectedIndex(index) }}
        />
      )}
      {changeSet && copiedAreas && (
        <Button onClick={() => changeSet((current) => ({ ...current, behavior: { ...current.behavior, contactAreas: { ...current.behavior.contactAreas, ...copiedAreas } } }))} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start' }}>
          {`Copy the contact areas of ${facing === 'left' ? 'right' : 'left'}, mirrored`}
        </Button>
      )}
      {changeSet && actionSet && lostSteps.length > 0 && (
        <LostContactAreas
          areas={lostSteps.map((stepId) => ({ stepId, area: actionSet.behavior.contactAreas[stepId] }))}
          stepNumber={changeArea && !step?.contactArea ? shownIndex + 1 : null}
          onMove={(stepId) => { if (step) changeSet((current) => moveContactArea(current, stepId, step.id)) }}
          onRemove={(stepIds) => changeSet((current) => stepIds.reduce((set, stepId) => setContactArea(set, stepId, null), current))}
        />
      )}
      {step && changeArea && (
        <ContactAreaControls
          key={step.id} stepNumber={shownIndex + 1} area={step.contactArea}
          onChange={changeArea} onAdd={() => changeArea(defaultContactArea(facing, baseFrame))}
        />
      )}
      {onChangeActionSet && mirroredSide && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{`${facingLabel(facing)} mirrors ${mirroredSide}, also its contact areas.`}</Typography>
          <Button onClick={() => showFacing(mirroredSide)} sx={dialogSecondaryButtonSx}>{`Edit ${mirroredSide}`}</Button>
        </Box>
      )}
    </Box>
  )
}

function LegendEntry({ color, isDashed, children }: { color: string; isDashed?: boolean; children: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontSize: 12, color: 'rgba(220,230,245,0.72)' }}>
      <Box aria-hidden sx={{ width: 14, height: 10, border: `2px ${isDashed ? 'dashed' : 'solid'} ${color}`, borderRadius: '2px' }} />
      {children}
    </Box>
  )
}
