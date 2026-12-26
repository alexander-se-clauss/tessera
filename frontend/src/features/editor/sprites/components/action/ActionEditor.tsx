import { inspectorFieldSx, inspectorSx } from '../../../components/assetDialogStyles'
import LinkIcon from '@mui/icons-material/Link'
import { Box, Button, Tab, Tabs, MenuItem, TextField, Tooltip, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { dialogSecondaryButtonSx } from '../../../components/dialogButtonStyles'
import { heldArtProblem, imageSize } from '../../../model/actionDrawing'
import { type Facing, resolveSpriteAction, type SpriteAction, type SpriteActionStep } from '../../../model/spriteActions'
import { idlePose } from '../../../model/spriteAnimation'
import { useActorImages } from '../../hooks/useActorImages'
import type { SelectionMode } from '../../hooks/useFrameSelection'
import { useStepPlayer } from '../../hooks/useStepPlayer'
import { ACTION_LIMITS, addStep, changeStep, facingLabel, limitOffset, linkableSide, linkedSide, linkSide, NO_POSE, ownSteps, removeStep, unlinkSide } from '../../model/actionDraft'
import type { SpriteDefinition, SpriteFrame, SpriteState } from '../../types/sprite'
import { StepperField } from '../state-detail/StepperField'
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
  const [isConfirmingLink, setIsConfirmingLink] = useState(false)

  const baseFrame = useMemo(() => ({ width: baseFrameWidth, height: baseFrameHeight }), [baseFrameWidth, baseFrameHeight])
  const usedActions = useMemo(() => [action], [action])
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
    setIsConfirmingLink(false)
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

  const linkTo = (side: 'left' | 'right') => {
    if (own.length > 0 && !isConfirmingLink) {
      setIsConfirmingLink(true)
      return
    }
    player.stop()
    setIsConfirmingLink(false)
    setSelectedIndex(0)
    onChange(linkSide(action, facing, side))
  }

  return (
    <>
      <Box sx={{ minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {link ? (
          <Box sx={{ m: 'auto', px: 4, maxWidth: 420, textAlign: 'center' }}>
            <LinkIcon sx={{ fontSize: 28, color: '#5d9eff', mb: 1 }} />
            <Typography sx={{ fontSize: 14, fontWeight: 600, mb: 0.5 }}>{`${facingLabel(facing)} mirrors ${link}`}</Typography>
            <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 2 }}>
              {`Every change of ${link} also appears here. Unlink to edit the frames of this side on their own.`}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
              <Button onClick={() => showFacing(link)} sx={dialogSecondaryButtonSx}>{`Edit ${link}`}</Button>
              <Button onClick={() => { player.stop(); onChange(unlinkSide(action, facing, baseFrame)) }} sx={dialogSecondaryButtonSx}>Unlink</Button>
            </Box>
          </Box>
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

      <Box component="aside" aria-label="Action inspector" sx={{ ...inspectorSx, minWidth: 0, gap: 1, '& > *': { flexShrink: 0 } }}>
        <Box role="group" aria-label="Action settings" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Box sx={settingGridSx()}>
            <Typography component="label" htmlFor="sprite-action-name" sx={settingLabelSx}>Action name</Typography>
            <TextField
              id="sprite-action-name" variant="standard" size="small" sx={inspectorFieldSx}
              value={action.name} error={!action.name.trim()}
              onChange={({ target }) => onChange({ ...action, name: target.value })}
            />
          </Box>
          {step && !player.isPlaying && (
            <Box sx={settingGridSx('24px')}>
              <Typography sx={settingLabelSx}>Duration</Typography>
              <StepperField
                key={step.id} label="Step duration" value={step.duration} min={1} max={ACTION_LIMITS.duration}
                onChange={duration => change({ duration })}
              />
              <Typography sx={settingLabelSx}>ms</Typography>
            </Box>
          )}
        </Box>
        <DirectionPicker
          selected={facing} onSelect={showFacing}
          status={side => linkedSide(action, side) ? 'linked' : action.sequences[side] ? 'ready' : 'empty'}
        />
        <ActionGuide compact height={88}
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
                <Box sx={{ ...settingGridSx('', 68), mb: 1 }}>
                  <Typography sx={settingLabelSx}>Sheet</Typography>
                  <TextField
                    select fullWidth variant="standard" size="small" value={sheetId ?? OWN_SHEET}
                    onChange={({ target }) => setChosenSheet(target.value === OWN_SHEET ? null : Number(target.value))}
                    slotProps={{ select: { 'aria-label': 'Sheet of the held art' } }}
                    sx={inspectorFieldSx}
                  >
                    <MenuItem value={OWN_SHEET}>This sprite</MenuItem>
                    {heldSprites.map(({ id, name }) => <MenuItem key={id} value={Number(id)}>{name}</MenuItem>)}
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
        {link && <Typography sx={{ fontSize: 12, color: 'rgba(220,230,245,0.52)' }}>{`Linked to ${link}`}</Typography>}
        {linkable && (
          <Tooltip describeChild title={own.length > 0 ? `Replaces the steps of this direction by a live mirror of ${linkable}` : `Shows ${linkable} mirrored, also after later changes`}>
            <Button startIcon={<LinkIcon />} onClick={() => linkTo(linkable)} color={isConfirmingLink ? 'error' : 'primary'} sx={{ alignSelf: 'flex-start', textTransform: 'none', flexShrink: 0 }}>
              {isConfirmingLink ? `Replace ${own.length} ${own.length === 1 ? 'step' : 'steps'}?` : `Mirror ${linkable}`}
            </Button>
          </Tooltip>
        )}
      </Box>
    </>
  )
}
