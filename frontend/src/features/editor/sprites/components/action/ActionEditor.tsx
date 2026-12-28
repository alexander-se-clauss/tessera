import { Box, Tab, Tabs, MenuItem, TextField, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { SpriteLabel } from '../../../components/actor-settings/SpriteLabel'
import { pickPreviewFrame } from '../../../components/actor-settings/spriteOptions'
import { heldArtProblem, imageSize } from '../../../model/actionDrawing'
import { type Facing, resolveSpriteAction, type SpriteAction, type SpriteActionStep } from '../../../model/spriteActions'
import { idlePose } from '../../../model/spriteAnimation'
import { useActorImages } from '../../hooks/useActorImages'
import type { SelectionMode } from '../../hooks/useFrameSelection'
import { useStepPlayer } from '../../hooks/useStepPlayer'
import { ACTION_LIMITS, addStep, changeStep, facingLabel, limitOffset, linkableSide, linkedSide, linkSide, NO_POSE, ownSteps, removeStep, unlinkSide } from '../../model/actionDraft'
import type { SpriteDefinition, SpriteFrame, SpriteState } from '../../types/sprite'
import { DurationRow } from '../inspector/DurationRow'
import { animationInspectorSx, inspectorHeaderSx } from '../inspector/inspectorStyles'
import { LinkedHint, MirrorButton, MirroredSide } from '../inspector/MirrorLink'
import { DirectionPicker } from '../DirectionPicker'
import { SingleFramePicker, SpriteFramePicker } from '../SingleFramePicker'
import { settingGridSx, settingLabelSx } from './actionStyles'
import { ActionGuide } from './ActionGuide'
import { ActionTimeline } from './ActionTimeline'
import { StepSettings } from './StepSettings'

/** Value of the select for the image of the edited sprite. */
const OWN_SHEET = 'own'

export type ActionEditorProps = {
  action: SpriteAction
  states: SpriteState[]
  imageUrl: string
  imageNaturalWidth: number
  imageNaturalHeight: number
  baseFrameWidth: number
  baseFrameHeight: number
  blockedColors: string[]
  /** The other sprites of the project, whose images can be held. */
  heldSprites: SpriteDefinition[]
  selectionMode: SelectionMode
  onSetSelectionMode: (mode: SelectionMode) => void
  onAddBlockedColor: (color: string) => void
  onRemoveBlockedColor: (color: string) => void
  onChange: (action: SpriteAction) => void
}

/** Edits an action: the sheet to pick frames from, and beside it the steps of one direction. */
export function ActionEditor({
  action, states, imageUrl, imageNaturalWidth, imageNaturalHeight, baseFrameWidth, baseFrameHeight, blockedColors, heldSprites,
  selectionMode, onSetSelectionMode, onAddBlockedColor, onRemoveBlockedColor, onChange,
}: ActionEditorProps) {
  const [facing, setFacing] = useState<Facing>('down')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [layer, setLayer] = useState<'pose' | 'art'>('pose')
  /** The sheet chosen for the art. Undefined follows the art of the step. */
  const [chosenSheet, setChosenSheet] = useState<number | null | undefined>(undefined)

  const baseFrame = useMemo(() => ({ width: baseFrameWidth, height: baseFrameHeight }), [baseFrameWidth, baseFrameHeight])
  const usedActions = useMemo(() => [action], [action])
  const heldFrames = useMemo(() => heldSprites.map(pickPreviewFrame), [heldSprites])
  const images = useActorImages(imageUrl, blockedColors, usedActions, heldSprites)
  const idle = useMemo(() => idlePose({ states }, facing), [facing, states])
  const steps = useMemo(() => {
    const resolved = resolveSpriteAction(action, facing, baseFrame)
    return resolved.ok ? resolved.steps : []
  }, [action, baseFrame, facing])
  const player = useStepPlayer(steps)

  const index = Math.max(0, Math.min(selectedIndex, steps.length - 1))
  const link = linkedSide(action, facing)
  const linkable = linkableSide(action, facing)
  const own = ownSteps(action, facing)
  const step: SpriteActionStep | undefined = own[index]
  const shownIndex = player.index ?? index
  const scene = { images, idle, baseFrame }

  const showFacing = (next: Facing) => {
    player.stop()
    setFacing(next)
    setSelectedIndex(0)
    setChosenSheet(undefined)
  }
  const selectStep = (next: number) => {
    player.stop()
    setSelectedIndex(next)
    setChosenSheet(undefined)
  }
  const addAfter = () => {
    onChange(addStep(action, facing, index))
    selectStep(own.length > 0 ? index + 1 : 0)
  }
  const change = (changes: Partial<SpriteActionStep>) => {
    if (step) onChange(changeStep(action, facing, index, changes))
  }

  const sheetId = chosenSheet === undefined ? step?.held?.spriteId ?? null : chosenSheet
  // Fill the other layer of a step before starting another one.
  const pickFrame = (frame: SpriteFrame) => {
    const changes: Partial<SpriteActionStep> = layer === 'pose'
      ? { body: frame, flipBody: false }
      : { held: { offsetX: 0, offsetY: 0, order: 'front', flip: false, spriteId: sheetId, frame } }
    if (step && !(layer === 'pose' ? step.body : step.held)) {
      change(changes)
      return
    }
    onChange(addStep(action, facing, own.length - 1, changes))
    selectStep(own.length)
  }

  const artProblem = (() => {
    const held = step?.held
    if (!held) return null
    if (held.spriteId !== null && !heldSprites.some(({ id }) => Number(id) === held.spriteId)) return 'Sprite was deleted'
    const resolved = steps[index]?.held
    return images && resolved && heldArtProblem(resolved, images, baseFrame) === 'outside_image' ? 'Outside the image' : null
  })()

  const sheetOf = (spriteId: number | null) => {
    const image = spriteId === null ? images?.sprite : images?.held.get(spriteId)
    return image ? imageSize(image) : null
  }

  const linkTo = (side: Facing) => {
    player.stop()
    setSelectedIndex(0)
    onChange(linkSide(action, facing, side))
  }

  return (
    <>
      <Box sx={{ minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {link ? (
          <MirroredSide
            side={facingLabel(facing)} source={link} onEditSource={() => showFacing(link)}
            onUnlink={() => { player.stop(); onChange(unlinkSide(action, facing, baseFrame)) }}
          />
        ) : (
          <Box sx={{ display: 'flex', flex: 1, minHeight: 0 }}>
            {layer === 'pose' || sheetId === null ? (
              <SingleFramePicker
                key="own" frame={layer === 'pose' ? step?.body ?? null : step?.held?.spriteId === null ? step.held.frame : null}
                onPick={pickFrame}
                onClear={() => change(layer === 'pose' ? NO_POSE : { held: null })}
                imageUrl={imageUrl} imageNaturalWidth={imageNaturalWidth} imageNaturalHeight={imageNaturalHeight}
                baseFrameWidth={baseFrameWidth} baseFrameHeight={baseFrameHeight}
                selectionMode={selectionMode} onSetSelectionMode={onSetSelectionMode} blockedColors={blockedColors} onAddBlockedColor={onAddBlockedColor} onRemoveBlockedColor={onRemoveBlockedColor}
              />
            ) : (
              <SpriteFramePicker
                key={sheetId} sprite={heldSprites.find(({ id }) => Number(id) === sheetId)}
                frame={step?.held?.spriteId === sheetId ? step.held.frame : null} onPick={pickFrame} onClear={() => change({ held: null })}
                selectionMode={selectionMode} onSetSelectionMode={onSetSelectionMode}
              />
            )}
          </Box>
        )}
      </Box>

      <Box component="aside" aria-label="Action inspector" sx={animationInspectorSx}>
        <Box sx={inspectorHeaderSx}>
          <Typography component="label" htmlFor="sprite-action-name" sx={{ ...settingLabelSx, flexShrink: 0 }}>Action name</Typography>
          <TextField
            id="sprite-action-name" fullWidth
            value={action.name} error={!action.name.trim()}
            onChange={({ target }) => onChange({ ...action, name: target.value })}
          />
        </Box>
        <DirectionPicker
          selected={facing} onSelect={showFacing}
          status={side => linkedSide(action, side) ? 'linked' : action.sequences[side] ? 'ready' : 'empty'}
        />
        <ActionGuide
          {...scene} step={steps[shownIndex] ?? null}
          onMoveArt={step?.held && !player.isPlaying ? ({ x, y }) => { if (step.held) change({ held: { ...step.held, offsetX: limitOffset(x), offsetY: limitOffset(y) } }) } : undefined}
        />
        <ActionTimeline
          {...scene} steps={steps} shownIndex={shownIndex} isPlaying={player.isPlaying}
          onRemove={step && !player.isPlaying ? () => {
            onChange(removeStep(action, facing, index))
            selectStep(Math.max(0, index - 1))
          } : undefined}
          onTogglePlay={player.isPlaying ? player.stop : player.play} onSelect={selectStep} onAdd={link ? undefined : addAfter}
        />
        {step && <DurationRow key={step.id} label="Step duration" value={step.duration} max={ACTION_LIMITS.duration} onChange={duration => change({ duration })} />}
        {!link && (
          <Box>
            <Tabs
              value={layer} onChange={(_, next) => setLayer(next)} variant="fullWidth" aria-label="Edit layer"
              sx={{ minHeight: 36, mb: 1, '& .MuiTab-root': { minHeight: 36, py: 0.5, fontSize: 14, textTransform: 'none' } }}
            >
              <Tab value="pose" label="Pose" id="pose-tab" aria-controls="layer-settings" />
              <Tab value="art" label="Held art" id="art-tab" aria-controls="layer-settings" />
            </Tabs>
            <Box role="tabpanel" id="layer-settings" aria-labelledby={layer + '-tab'}>
              {layer === 'art' && (
                <Box sx={{ ...settingGridSx(), mb: 1 }}>
                  <Typography sx={settingLabelSx}>Sheet</Typography>
                  <TextField
                    select fullWidth value={sheetId ?? OWN_SHEET}
                    onChange={({ target }) => setChosenSheet(target.value === OWN_SHEET ? null : Number(target.value))}
                    slotProps={{ select: { 'aria-label': 'Sheet of the held art' } }}
                  >
                    <MenuItem value={OWN_SHEET}>This sprite</MenuItem>
                    {heldSprites.map(({ id, name }, index) => <MenuItem key={id} value={Number(id)}><SpriteLabel name={name} frame={heldFrames[index]} /></MenuItem>)}
                    {sheetId !== null && !heldSprites.some(({ id }) => Number(id) === sheetId) && <MenuItem value={sheetId} disabled>Deleted sprite</MenuItem>}
                  </TextField>
                </Box>
              )}
              {!step && (
                <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                  Pick {layer === 'pose' ? 'a pose' : 'held art'} on the sheet to start this direction.
                </Typography>
              )}
              {step && (
                <StepSettings layer={layer} key={step.id} step={step} baseFrame={baseFrame} poseSheet={sheetOf(null)} artSheet={step.held && sheetOf(step.held.spriteId)} artProblem={artProblem} onChange={change} />
              )}
            </Box>
          </Box>
        )}
        {link && <LinkedHint source={link} />}
        {linkable && <MirrorButton key={facing} source={linkable} ownCount={own.length} itemName="step" onLink={() => linkTo(linkable)} />}
      </Box>
    </>
  )
}
