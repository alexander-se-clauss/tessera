import EastIcon from '@mui/icons-material/East'
import LinkIcon from '@mui/icons-material/Link'
import NorthIcon from '@mui/icons-material/North'
import SouthIcon from '@mui/icons-material/South'
import WestIcon from '@mui/icons-material/West'
import { Box, Button, ButtonBase, MenuItem, TextField, Tooltip, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { dialogSecondaryButtonSx } from '../../../components/dialogButtonStyles'
import { heldArtProblem } from '../../../model/actionDrawing'
import { type Facing, FACINGS, resolveSpriteAction, type SpriteAction, type SpriteActionStep } from '../../../model/spriteActions'
import { idlePose } from '../../../model/spriteAnimation'
import { useActorImages } from '../../hooks/useActorImages'
import type { SelectionMode } from '../../hooks/useFrameSelection'
import { useLoadedImage } from '../../hooks/useLoadedImage'
import { useStepPlayer } from '../../hooks/useStepPlayer'
import { addStep, changeStep, facingLabel, limitOffset, linkableSide, linkedSide, linkSide, ownSteps, removeStep, unlinkSide } from '../../model/actionDraft'
import type { SpriteDefinition, SpriteFrame, SpriteState } from '../../types/sprite'
import { FramePicker } from '../FramePicker'
import { ColorRemoval } from '../state-detail/ColorRemoval'
import { ActionGuide } from './ActionGuide'
import { choiceSx } from './actionStyles'
import { ActionTimeline } from './ActionTimeline'
import { StepSettings } from './StepSettings'

const FACING_ICONS = { up: NorthIcon, down: SouthIcon, left: WestIcon, right: EastIcon }

/** Value of the select for the image of the edited sprite. */
const OWN_SHEET = 'own'
const PICKED = 'picked'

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
  const addAfter = (changes?: Partial<SpriteActionStep>) => {
    onChange(addStep(action, facing, index, changes))
    selectStep(own.length > 0 ? index + 1 : 0)
  }
  /** Picking a frame for a direction without steps creates the first one. */
  const change = (changes: Partial<SpriteActionStep>) => {
    if (step) onChange(changeStep(action, facing, index, changes))
    else addAfter(changes)
  }

  const sheetId = chosenSheet === undefined ? step?.held?.spriteId ?? null : chosenSheet
  const pickArt = (frame: SpriteFrame) => change({
    held: { offsetX: 0, offsetY: 0, order: 'front', ...step?.held, flip: false, spriteId: sheetId, frame },
  })

  const artProblem = (() => {
    const held = step?.held
    if (!held) return null
    if (held.spriteId !== null && !heldSprites.some(({ id }) => Number(id) === held.spriteId)) return 'Sprite was deleted'
    const resolved = steps[index]?.held
    return images && resolved && heldArtProblem(resolved, images, baseFrame) === 'outside_image' ? 'Outside the image' : null
  })()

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
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 1.5, minHeight: 52 }}>
              <ButtonBase aria-pressed={layer === 'pose'} onClick={() => setLayer('pose')} sx={choiceSx(layer === 'pose')}>Pick pose</ButtonBase>
              <ButtonBase aria-pressed={layer === 'art'} onClick={() => setLayer('art')} sx={choiceSx(layer === 'art')}>Pick held art</ButtonBase>
              {layer === 'art' && (
                <TextField
                  select size="small" value={sheetId ?? OWN_SHEET}
                  onChange={({ target }) => setChosenSheet(target.value === OWN_SHEET ? null : Number(target.value))}
                  slotProps={{ select: { 'aria-label': 'Sheet of the held art' } }}
                  sx={{ minWidth: 180, '& .MuiInputBase-root': { height: 36, fontSize: 13 } }}
                >
                  <MenuItem value={OWN_SHEET}>This sprite</MenuItem>
                  {heldSprites.map(({ id, name }) => <MenuItem key={id} value={Number(id)}>{name}</MenuItem>)}
                  {sheetId !== null && !heldSprites.some(({ id }) => Number(id) === sheetId) && <MenuItem value={sheetId} disabled>Deleted sprite</MenuItem>}
                </TextField>
              )}
            </Box>
            <Box sx={{ flex: 1, minHeight: 0 }}>
              {layer === 'pose' || sheetId === null ? (
                <LayerPicker
                  key="own" frame={layer === 'pose' ? step?.body ?? null : step?.held?.spriteId === null ? step.held.frame : null}
                  onPick={layer === 'pose' ? (body) => change({ body, flipBody: false }) : pickArt}
                  onClear={() => change(layer === 'pose' ? { body: null, flipBody: false } : { held: null })}
                  imageUrl={imageUrl} imageNaturalWidth={imageNaturalWidth} imageNaturalHeight={imageNaturalHeight}
                  baseFrameWidth={baseFrameWidth} baseFrameHeight={baseFrameHeight}
                  selectionMode={selectionMode} onSetSelectionMode={onSetSelectionMode} blockedColors={blockedColors} onAddBlockedColor={onAddBlockedColor}
                />
              ) : (
                <OtherSheetPicker
                  key={sheetId} sprite={heldSprites.find(({ id }) => Number(id) === sheetId)}
                  frame={step?.held?.spriteId === sheetId ? step.held.frame : null} onPick={pickArt} onClear={() => change({ held: null })}
                  selectionMode={selectionMode} onSetSelectionMode={onSetSelectionMode}
                />
              )}
            </Box>
          </>
        )}
      </Box>

      <Box sx={{ minWidth: 0, minHeight: 0, overflowY: 'auto', borderLeft: '1px solid rgba(255,255,255,0.06)', pl: 2, pr: 2.5, py: 1.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <TextField
          label="Action name" size="small" value={action.name} error={!action.name.trim()}
          onChange={({ target }) => onChange({ ...action, name: target.value })}
        />
        <Box role="group" aria-label="Direction" sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0.5, flexShrink: 0 }}>
          {FACINGS.map((side) => {
            const Icon = linkedSide(action, side) ? LinkIcon : FACING_ICONS[side]
            const label = facingLabel(side)
            return (
              <ButtonBase key={side} aria-label={label} aria-pressed={facing === side} onClick={() => showFacing(side)} sx={{ ...choiceSx(facing === side), px: 0.5, opacity: action.sequences[side] || facing === side ? 1 : 0.55 }}>
                <Icon sx={{ fontSize: 14 }} />{label}
              </ButtonBase>
            )
          })}
        </Box>
        <ActionGuide
          {...scene} step={steps[shownIndex] ?? null}
          onMoveArt={step?.held && !player.isPlaying ? ({ x, y }) => { if (step.held) change({ held: { ...step.held, offsetX: limitOffset(x), offsetY: limitOffset(y) } }) } : undefined}
        />
        <ActionTimeline
          {...scene} steps={steps} shownIndex={shownIndex} isPlaying={player.isPlaying}
          onTogglePlay={player.isPlaying ? player.stop : player.play} onSelect={selectStep} onAdd={link ? undefined : () => addAfter()}
        />
        {link && <Typography sx={{ fontSize: 12, color: 'rgba(220,230,245,0.52)' }}>{`Linked to ${link}`}</Typography>}
        {step && (
          <StepSettings key={step.id} step={step} artProblem={artProblem} onChange={change} onRemove={() => {
            onChange(removeStep(action, facing, index))
            selectStep(Math.max(0, index - 1))
          }} />
        )}
        {linkable && (
          <Tooltip describeChild title={own.length > 0 ? `Replaces the steps of this direction by a live mirror of ${linkable}` : `Shows ${linkable} mirrored, also after later changes`}>
            <Button startIcon={<LinkIcon />} onClick={() => linkTo(linkable)} color={isConfirmingLink ? 'error' : 'primary'} sx={{ alignSelf: 'flex-start', textTransform: 'none', flexShrink: 0 }}>
              {isConfirmingLink ? `Replace ${own.length} ${own.length === 1 ? 'step' : 'steps'}?` : `Mirror ${linkable}`}
            </Button>
          </Tooltip>
        )}
        <ColorRemoval blockedColors={blockedColors} onRemoveBlockedColor={onRemoveBlockedColor} />
      </Box>
    </>
  )
}

type LayerPickerProps = Omit<Parameters<typeof FramePicker>[0], 'states' | 'activeStateId' | 'isNumbered' | 'onAddFrame' | 'onRemoveFrame'> & {
  frame: SpriteFrame | null
  onPick: (frame: SpriteFrame) => void
  onClear: () => void
}

/** The frame picker for one frame: another one replaces it, and a click on it removes it. */
function LayerPicker({ frame, onPick, onClear, ...props }: LayerPickerProps) {
  const states = useMemo<SpriteState[]>(() => [{ id: PICKED, name: '', tag: 'custom', frames: frame ? [frame] : [] }], [frame])
  return <FramePicker {...props} isNumbered={false} states={states} activeStateId={PICKED} onAddFrame={(_id, picked) => onPick(picked)} onRemoveFrame={onClear} />
}

type OtherSheetPickerProps = Pick<LayerPickerProps, 'frame' | 'onPick' | 'onClear' | 'selectionMode' | 'onSetSelectionMode'> & { sprite: SpriteDefinition | undefined }

function OtherSheetPicker({ sprite, ...props }: OtherSheetPickerProps) {
  const image = useLoadedImage(sprite?.imageUrl ?? '')
  if (!sprite) {
    return <Typography sx={{ p: 4, fontSize: 13, textAlign: 'center', color: 'text.secondary' }}>This sprite was deleted. Choose another sheet.</Typography>
  }
  return (
    <LayerPicker
      {...props} imageUrl={sprite.imageUrl} imageNaturalWidth={image?.naturalWidth ?? 0} imageNaturalHeight={image?.naturalHeight ?? 0}
      baseFrameWidth={sprite.baseFrameWidth} baseFrameHeight={sprite.baseFrameHeight} blockedColors={sprite.blockedColors}
    />
  )
}
