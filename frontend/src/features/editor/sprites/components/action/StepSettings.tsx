import { useState } from 'react'
import CloseIcon from '@mui/icons-material/Close'
import FlipIcon from '@mui/icons-material/Flip'
import { Box, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material'
import { getSpriteFrameSourceRect, moveFrameOnSheet, type SpriteFrame } from '../../../model/sprite'
import type { Size, SpriteActionStep } from '../../../model/spriteActions'
import { ACTION_LIMITS, NO_POSE } from '../../model/actionDraft'
import { StepperField } from '../state-detail/StepperField'
import { choiceSx, sectionLabelSx, settingLabelSx } from './actionStyles'

type StepSettingsProps = {
  step: SpriteActionStep
  baseFrame: Size
  /** Sizes of the images that the pose and the held art are cut from. Null while they are unknown. */
  poseSheet: Size | null
  artSheet: Size | null
  /** Why the held art is not shown. */
  artProblem: string | null
  onChange: (changes: Partial<SpriteActionStep>) => void
  onRemove: () => void
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Tooltip title={label}>
      <IconButton size="small" aria-label={label} onClick={onClick} sx={{ color: '#6a737d', '&:hover': { color: '#e84b4a', background: 'rgba(255,255,255,0.04)' } }}>
        <CloseIcon sx={{ fontSize: 14 }} />
      </IconButton>
    </Tooltip>
  )
}

function FlipButton({ label, isFlipped, onChange }: { label: string; isFlipped: boolean; onChange: (isFlipped: boolean) => void }) {
  return (
    <Tooltip title={label}>
      <ButtonBase aria-label={label} aria-pressed={isFlipped} onClick={() => onChange(!isFlipped)} sx={{ ...choiceSx(isFlipped), px: 0.75, height: 28 }}>
        <FlipIcon sx={{ fontSize: 16 }} />
      </ButtonBase>
    </Tooltip>
  )
}

type Position = { x?: number; y?: number }

/** One row with X and Y in pixels. */
function PositionRow({ caption, hint, label, x, y, min, max, onChange }: {
  caption: string
  hint: string
  label: string
  x: number
  y: number
  min: number
  max: { x: number; y: number }
  onChange: (position: Position) => void
}) {
  return (
    <>
      <Tooltip title={hint} placement="left"><Typography sx={settingLabelSx}>{caption}</Typography></Tooltip>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 1 }}>
        <StepperField label={`${label} X`} value={x} min={min} max={max.x} onChange={(value) => onChange({ x: value })} />
        <StepperField label={`${label} Y`} value={y} min={min} max={max.y} onChange={(value) => onChange({ y: value })} />
      </Box>
      <Typography sx={settingLabelSx}>px</Typography>
    </>
  )
}

const LIMIT = { x: ACTION_LIMITS.offset, y: ACTION_LIMITS.offset }

/** Where the frame is cut from the image. */
function SheetRow({ label, frame, baseFrame, sheet, onChange }: { label: string; frame: SpriteFrame; baseFrame: Size; sheet: Size | null; onChange: (frame: SpriteFrame) => void }) {
  const { x, y, width, height } = getSpriteFrameSourceRect(frame, baseFrame.width, baseFrame.height)
  if (!sheet) return null
  return (
    <PositionRow
      caption="On sheet" hint="Where the picture is cut from the sheet" label={`${label} on sheet`} x={x} y={y}
      min={0} max={{ x: Math.max(0, sheet.width - width), y: Math.max(0, sheet.height - height) }}
      onChange={(position) => onChange(moveFrameOnSheet(frame, position, baseFrame.width, baseFrame.height))}
    />
  )
}

export function StepSettings({ step, baseFrame, poseSheet, artSheet, artProblem, onChange, onRemove }: StepSettingsProps) {
  const [showSheet, setShowSheet] = useState(false)
  const { body, flipBody = false, bodyOffsetX = 0, bodyOffsetY = 0, held } = step
  const changeArt = (changes: Partial<NonNullable<typeof held>>) => { if (held) onChange({ held: { ...held, ...changes } }) }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography sx={sectionLabelSx}>Step settings</Typography>
        <RemoveButton label="Delete step" onClick={onRemove} />
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: '60px minmax(0, 1fr) auto', columnGap: 1, rowGap: 1, alignItems: 'center', minHeight: 36 }}>
        <Typography sx={settingLabelSx}>Duration</Typography>
        <StepperField label="Step duration" value={step.duration} min={1} max={ACTION_LIMITS.duration} onChange={(duration) => onChange({ duration })} />
        <Typography sx={settingLabelSx}>ms</Typography>

        <Typography sx={settingLabelSx}>Pose</Typography>
        <Typography sx={{ fontSize: 13 }}>{body ? 'Own frame' : 'Idle pose'}</Typography>
        {body ? (
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <FlipButton label="Flip pose" isFlipped={flipBody} onChange={(value) => onChange({ flipBody: value })} />
            <RemoveButton label="Remove pose" onClick={() => onChange(NO_POSE)} />
          </Box>
        ) : <Box />}
        {body && (
          <>
            {showSheet && <SheetRow label="Pose" frame={body} baseFrame={baseFrame} sheet={poseSheet} onChange={(frame) => onChange({ body: frame })} />}
            <PositionRow
              caption="Offset" hint="Moves the pose from its usual place" label="Pose" x={bodyOffsetX} y={bodyOffsetY} min={-ACTION_LIMITS.offset} max={LIMIT}
              onChange={({ x = bodyOffsetX, y = bodyOffsetY }) => onChange({ bodyOffsetX: x, bodyOffsetY: y })}
            />
          </>
        )}

        <Typography sx={settingLabelSx}>Held art</Typography>
        <Typography sx={{ fontSize: 13, color: artProblem ? '#ff9080' : undefined }}>{artProblem ?? (held ? 'Shown' : 'None')}</Typography>
        {held ? (
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <FlipButton label="Flip held art" isFlipped={held.flip ?? false} onChange={(flip) => changeArt({ flip })} />
            <RemoveButton label="Remove held art" onClick={() => onChange({ held: null })} />
          </Box>
        ) : <Box />}

        {held && (
          <>
            {showSheet && <SheetRow label="Held art" frame={held.frame} baseFrame={baseFrame} sheet={artSheet} onChange={(frame) => changeArt({ frame })} />}
            <PositionRow
              caption="Offset" hint="Where the art is, from the upper left corner of the character" label="Held art" x={held.offsetX} y={held.offsetY} min={-ACTION_LIMITS.offset} max={LIMIT}
              onChange={({ x = held.offsetX, y = held.offsetY }) => changeArt({ offsetX: x, offsetY: y })}
            />

            <Typography sx={settingLabelSx}>Order</Typography>
            <Box sx={{ display: 'flex', gap: 0.5, gridColumn: '2 / -1' }}>
              {([['front', 'In front'], ['back', 'Behind']] as const).map(([order, label]) => (
                <ButtonBase key={order} aria-pressed={held.order === order} onClick={() => changeArt({ order })} sx={choiceSx(held.order === order)}>{label}</ButtonBase>
              ))}
            </Box>
          </>
        )}
      </Box>
      {(body || held) && (
        <ButtonBase aria-expanded={showSheet} onClick={() => setShowSheet(!showSheet)} sx={{ ...choiceSx(showSheet), alignSelf: 'flex-start' }}>
          {showSheet ? 'Hide sheet coordinates' : 'Show sheet coordinates'}
        </ButtonBase>
      )}
    </Box>
  )
}
