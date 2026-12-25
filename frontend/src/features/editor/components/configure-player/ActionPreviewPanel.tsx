import EditIcon from '@mui/icons-material/Edit'
import { Box, Button, ButtonBase, Typography } from '@mui/material'
import { type ReactNode, useMemo, useState } from 'react'
import type { Item } from '../../model/equipment'
import { resolveItemAction } from '../../model/itemActions'
import { type Facing, FACINGS } from '../../model/spriteActions'
import { idlePose } from '../../model/spriteAnimation'
import type { CollisionBox } from '../../model/types'
import { ActionGuide } from '../../sprites/components/action/ActionGuide'
import { choiceSx } from '../../sprites/components/action/actionStyles'
import { ActionTimeline } from '../../sprites/components/action/ActionTimeline'
import { useActorImages } from '../../sprites/hooks/useActorImages'
import { useStepPlayer } from '../../sprites/hooks/useStepPlayer'
import { facingLabel } from '../../sprites/model/actionDraft'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { itemProblemText } from './itemProblemText'
import type { ItemProblem, PlayerDraft } from './playerDraft'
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
}

/** Shows what an item does: one direction of its animation, with the box of the movement and the area that hits. */
export function ActionPreviewPanel({ item, draft: { equipment, loadout }, sprite, sprites, collisionBox, emptyText, onEditSprite }: ActionPreviewPanelProps) {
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
  const problem: ItemProblem | null = !item || resolved?.ok ? null : resolved?.problem ?? 'missing_action_set'

  const spriteActionId = resolved?.ok ? resolved.action.spriteActionId : null
  const usedActions = useMemo(() => actions.filter(({ id }) => id === spriteActionId), [actions, spriteActionId])
  const heldSprites = useMemo(() => sprites.map((option) => option.sprite), [sprites])
  const images = useActorImages(imageUrl, blockedColors, usedActions, heldSprites)
  const idle = useMemo(() => idlePose({ states }, facing), [facing, states])

  const player = useStepPlayer(steps)
  const shownIndex = player.index ?? Math.max(0, Math.min(selectedIndex, steps.length - 1))
  const step = steps[shownIndex] ?? null
  const scene = { images, idle, baseFrame }
  const hasLostArt = steps.some(({ held }) => held && held.spriteId !== null && !sprites.some(({ id }) => id === held.spriteId))

  const message = item ? problem && itemProblemText(problem, sprite.name, facingLabel(facing)) : emptyText
  const isSpriteToBlame = problem === 'missing_sequence' || problem === 'broken_mirror' || (problem !== null && problem !== 'missing_action_set' && actions.length === 0)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
        <Box role="group" aria-label="Direction" sx={{ display: 'flex', gap: 0.5 }}>
          {FACINGS.map((side) => (
            <ButtonBase key={side} aria-pressed={facing === side} onClick={() => { player.stop(); setSelectedIndex(0); setFacing(side) }} sx={choiceSx(facing === side)}>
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
        height={292}
        renderOverlay={(zoom) => (
          <>
            <AreaOutline
              label="Movement box" color={MOVEMENT_COLOR} zoom={zoom}
              area={{ x: collisionBox.offsetX ?? 0, y: collisionBox.offsetY ?? 0, width: collisionBox.width, height: collisionBox.height }}
            />
            {step?.contactArea && <AreaOutline label="Contact area" color={CONTACT_COLOR} isDashed zoom={zoom} area={step.contactArea} />}
          </>
        )}
      />
      {message && (
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
          <Typography role="status" sx={{ flex: 1, minWidth: 200, fontSize: 13, lineHeight: 1.5, color: problem && problem !== 'missing_action_set' ? 'warning.main' : 'text.secondary' }}>{message}</Typography>
          {isSpriteToBlame && <Button startIcon={<EditIcon sx={{ fontSize: 16 }} />} onClick={onEditSprite} sx={dialogSecondaryButtonSx}>Edit sprite</Button>}
        </Box>
      )}
      {hasLostArt && <Typography role="status" sx={{ fontSize: 13, color: 'warning.main' }}>A sprite with held art was deleted. The art is not shown.</Typography>}
      {steps.length > 0 && (
        <ActionTimeline
          {...scene} steps={steps} shownIndex={shownIndex} isPlaying={player.isPlaying}
          onTogglePlay={player.isPlaying ? player.stop : player.play}
          onSelect={(index) => { player.stop(); setSelectedIndex(index) }}
        />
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

type AreaOutlineProps = {
  label: string
  color: string
  isDashed?: boolean
  zoom: number
  area: { x: number; y: number; width: number; height: number }
}

function AreaOutline({ label, color, isDashed, zoom, area }: AreaOutlineProps) {
  return (
    <Box
      role="img"
      aria-label={`${label}: ${area.width}×${area.height} px at ${area.x}, ${area.y}`}
      sx={{ position: 'absolute', pointerEvents: 'none', border: `2px ${isDashed ? 'dashed' : 'solid'} ${color}`, background: `${color}1f` }}
      style={{ left: area.x * zoom, top: area.y * zoom, width: area.width * zoom, height: area.height * zoom }}
    />
  )
}
