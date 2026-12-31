import { Box, TextField, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { imageSize } from '../../../model/actionDrawing'
import { type Facing, resolveSpriteAction, type SpriteAction, type SpriteActionStep, type SpritePart, type PlacedPart } from '../../../model/spriteActions'
import { idlePose } from '../../../model/spriteAnimation'
import { actionSpriteIds, stateSpriteIds, stepArt, withStepArt } from '../../../model/spriteParts'
import { useActorImages } from '../../hooks/useActorImages'
import { usePartSelection } from '../../hooks/usePartSelection'
import type { SelectionMode } from '../../hooks/useFrameSelection'
import { useStepPlayer } from '../../hooks/useStepPlayer'
import { ACTION_LIMITS, addStep, changeStep, facingLabel, limitOffset, linkableSide, linkedSide, linkSide, NO_POSE, ownSteps, removeStep, unlinkSide } from '../../model/actionDraft'
import type { SpriteDefinition, SpriteFrame, SpriteState } from '../../types/sprite'
import { DurationRow } from '../inspector/DurationRow'
import { animationInspectorSx, inspectorHeaderSx } from '../inspector/inspectorStyles'
import { LayerTabs } from '../inspector/LayerTabs'
import { PartProblem, PartSettings, PartSheet } from '../inspector/PartSettings'
import { LinkedHint, MirrorButton, MirroredSide } from '../inspector/MirrorLink'
import { DirectionPicker } from '../DirectionPicker'
import { SingleFramePicker, SpriteFramePicker } from '../SingleFramePicker'
import { settingLabelSx } from './actionStyles'
import { ActionGuide } from './ActionGuide'
import { ActionTimeline } from './ActionTimeline'
import { PoseSettings } from './PoseSettings'

const LAYERS = [['pose', 'Pose'], ['art', 'Held art']] as const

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

  const baseFrame = useMemo(() => ({ width: baseFrameWidth, height: baseFrameHeight }), [baseFrameWidth, baseFrameHeight])
  const partSpriteIds = useMemo(() => [...stateSpriteIds(states), ...actionSpriteIds([action])], [action, states])
  const images = useActorImages(imageUrl, blockedColors, partSpriteIds, heldSprites)
  const idle = useMemo(() => idlePose({ states, baseFrameWidth, baseFrameHeight }, facing), [baseFrameHeight, baseFrameWidth, facing, states])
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
  const art = step ? stepArt<SpritePart>(step) : []
  const selection = usePartSelection(art, `${facing} ${step?.id}`)
  const { part, sheetId } = selection
  const shownIndex = player.index ?? index
  const scene = { images, idle, baseFrame }

  const showFacing = (next: Facing) => {
    player.stop()
    setFacing(next)
    setSelectedIndex(0)
  }
  const selectStep = (next: number) => {
    player.stop()
    setSelectedIndex(next)
  }
  const addAfter = () => {
    onChange(addStep(action, facing, index))
    selectStep(own.length > 0 ? index + 1 : 0)
  }
  const change = (changes: Partial<SpriteActionStep>) => {
    if (step) onChange(changeStep(action, facing, index, changes))
  }

  const changeArt = (parts: SpritePart[]) => change(withStepArt(parts))
  const removePart = () => {
    changeArt(art.toSpliced(selection.index, 1))
    selection.select(selection.index - 1)
  }
  // Fill the other layer of a step before starting another one. A step with several parts is finished first, too.
  const pickFrame = (frame: SpriteFrame) => {
    const isOpen = layer === 'pose' ? !step?.body : !part || art.length > 1
    if (step && isOpen) {
      change(layer === 'pose' ? { body: frame, flipBody: false } : withStepArt(selection.withPicture(frame)))
      return
    }
    onChange(addStep(action, facing, own.length - 1, layer === 'pose'
      ? { body: frame, flipBody: false }
      : { held: { offsetX: 0, offsetY: 0, order: 'front', flip: false, spriteId: sheetId, frame } }))
    selectStep(own.length)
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
                key="own" frame={layer === 'pose' ? step?.body ?? null : part?.spriteId === null ? part.frame : null}
                onPick={pickFrame}
                onClear={() => { if (layer === 'pose') change(NO_POSE); else removePart() }}
                imageUrl={imageUrl} imageNaturalWidth={imageNaturalWidth} imageNaturalHeight={imageNaturalHeight}
                baseFrameWidth={baseFrameWidth} baseFrameHeight={baseFrameHeight}
                selectionMode={selectionMode} onSetSelectionMode={onSetSelectionMode} blockedColors={blockedColors} onAddBlockedColor={onAddBlockedColor} onRemoveBlockedColor={onRemoveBlockedColor}
              />
            ) : (
              <SpriteFramePicker
                key={sheetId} sprite={heldSprites.find(({ id }) => Number(id) === sheetId)}
                frame={part?.spriteId === sheetId ? part.frame : null} onPick={pickFrame} onClear={removePart}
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
          art={part ? stepArt<PlacedPart>(steps[index])[selection.index] : undefined}
          onMoveArt={part && !player.isPlaying ? ({ x, y }) => changeArt(art.with(selection.index, { ...part, offsetX: limitOffset(x), offsetY: limitOffset(y) })) : undefined}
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
          <LayerTabs value={layer} layers={LAYERS} onChange={setLayer}>
            {layer === 'art' && <PartSheet name="Held art" selection={selection} sprites={heldSprites} />}
            {!step && (
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                Pick {layer === 'pose' ? 'a pose' : 'held art'} on the sheet to start this direction.
              </Typography>
            )}
            {step && layer === 'pose' && <PoseSettings key={step.id} step={step} baseFrame={baseFrame} sheet={images && imageSize(images.sprite)} onChange={change} />}
            {step && layer === 'pose' && <PartProblem parts={art} images={images} sprites={heldSprites} baseFrame={baseFrame} />}
            {step && layer === 'art' && (
              <PartSettings key={`${step.id} ${selection.index}`} name="Held art" parts={art} selection={selection} images={images} sprites={heldSprites} baseFrame={baseFrame} onChange={changeArt} />
            )}
          </LayerTabs>
        )}
        {link && <LinkedHint source={link} />}
        {linkable && <MirrorButton key={facing} source={linkable} ownCount={own.length} itemName="step" onLink={() => linkTo(linkable)} />}
      </Box>
    </>
  )
}
