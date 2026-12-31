import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import FlipIcon from '@mui/icons-material/Flip'
import FlipToBackIcon from '@mui/icons-material/FlipToBack'
import FlipToFrontIcon from '@mui/icons-material/FlipToFront'
import { Box, ButtonBase, IconButton, MenuItem, TextField, Tooltip, Typography } from '@mui/material'
import { useMemo } from 'react'
import { SpriteLabel } from '../../../components/actor-settings/SpriteLabel'
import { pickPreviewFrame } from '../../../components/actor-settings/spriteOptions'
import { type ActorImages, heldArtProblem, imageSize } from '../../../model/actionDrawing'
import { getSpriteFrameSourceRect, moveFrameOnSheet, type SpriteDefinition, type SpriteFrame } from '../../../model/sprite'
import { placePart, type Size, type SpritePart } from '../../../model/spritePlacement'
import { MAX_PARTS, movePart } from '../../../model/spriteParts'
import type { PartSelection } from '../../hooks/usePartSelection'
import { ACTION_LIMITS } from '../../model/actionDraft'
import { choiceSx, settingGridSx, settingLabelSx } from '../action/actionStyles'
import { PositionRow } from './PositionRow'

/** Value of the select for the image of the edited sprite. */
const OWN_SHEET = 'own'
const LIMIT = { x: ACTION_LIMITS.offset, y: ACTION_LIMITS.offset }

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Tooltip title={label}>
      <IconButton size="small" aria-label={label} onClick={onClick} sx={{ color: '#6a737d', '&:hover': { color: '#e84b4a', background: 'rgba(255,255,255,0.04)' } }}>
        <CloseIcon sx={{ fontSize: 14 }} />
      </IconButton>
    </Tooltip>
  )
}

export function FlipButton({ label, isFlipped, isVertical = false, onChange }: { label: string; isFlipped: boolean; isVertical?: boolean; onChange: (isFlipped: boolean) => void }) {
  return (
    <Tooltip title={label}>
      <ButtonBase aria-label={label} aria-pressed={isFlipped} onClick={() => onChange(!isFlipped)} sx={{ ...choiceSx(isFlipped), px: 0.75, height: 28 }}>
        <FlipIcon sx={{ fontSize: 16, ...(isVertical && { transform: 'rotate(90deg)' }) }} />
      </ButtonBase>
    </Tooltip>
  )
}

/** Where the frame is cut from the image. */
export function SheetRow({ label, frame, baseFrame, sheet, onChange }: { label: string; frame: SpriteFrame; baseFrame: Size; sheet: Size | null; onChange: (frame: SpriteFrame) => void }) {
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

/** Why the part is not shown, or null. */
function problemOf(part: SpritePart, sprites: SpriteDefinition[], images: ActorImages | null, baseFrame: Size) {
  if (part.spriteId !== null && !sprites.some(({ id }) => Number(id) === part.spriteId)) return 'Sprite was deleted'
  return images && heldArtProblem(placePart(part, null, baseFrame), images, baseFrame) === 'outside_image' ? 'Outside the image' : null
}

/** The first problem of these parts, so that it can be seen without selecting the part. */
export function PartProblem({ parts, sprites, images, baseFrame }: Pick<PartSettingsProps, 'parts' | 'sprites' | 'images' | 'baseFrame'>) {
  const problem = parts.map((part) => problemOf(part, sprites, images, baseFrame)).find(Boolean)
  return problem ? <Typography color="error" sx={{ fontSize: 13 }}>{problem}</Typography> : null
}

/** The sheet from which the next picture of a part is picked. */
export function PartSheet({ name, selection: { sheetId, chooseSheet }, sprites }: { name: string; selection: PartSelection; sprites: SpriteDefinition[] }) {
  const pictures = useMemo(() => sprites.map((sprite) => pickPreviewFrame(sprite, sprites)), [sprites])
  return (
    <Box sx={{ ...settingGridSx(), mb: 1 }}>
      <Typography sx={settingLabelSx}>Sheet</Typography>
      <TextField
        select fullWidth value={sheetId ?? OWN_SHEET}
        onChange={({ target }) => chooseSheet(target.value === OWN_SHEET ? null : Number(target.value))}
        slotProps={{ select: { 'aria-label': `Sheet of the ${name.toLowerCase()}` } }}
      >
        <MenuItem value={OWN_SHEET}>This sprite</MenuItem>
        {sprites.map(({ id, name }, index) => <MenuItem key={id} value={Number(id)}><SpriteLabel name={name} frame={pictures[index]} /></MenuItem>)}
        {sheetId !== null && !sprites.some(({ id }) => Number(id) === sheetId) && <MenuItem value={sheetId} disabled>Deleted sprite</MenuItem>}
      </TextField>
    </Box>
  )
}

type PartSettingsProps = {
  /** What a part is called: "Part" or "Held art". */
  name: string
  parts: SpritePart[]
  selection: PartSelection
  images: ActorImages | null
  sprites: SpriteDefinition[]
  baseFrame: Size
  onChange: (parts: SpritePart[]) => void
}

/** The parts of a frame or a step, and the settings of the selected one. */
export function PartSettings({ name, parts, selection: { index, part, select }, images, sprites, baseFrame, onChange }: PartSettingsProps) {
  const change = (changes: Partial<SpritePart>) => { if (part) onChange(parts.with(index, { ...part, ...changes })) }
  const move = (direction: 'front' | 'back') => {
    const moved = movePart(parts, index, direction)
    onChange(moved.parts)
    select(moved.index)
  }
  const remove = () => {
    onChange(parts.toSpliced(index, 1))
    select(index - 1)
  }
  const image = part && (part.spriteId === null ? images?.sprite : images?.held.get(part.spriteId))
  const lower = name.toLowerCase()

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {parts.length > 0 && (
        <Box role="group" aria-label="Parts" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
          {parts.map((_, place) => (
            <ButtonBase key={place} aria-label={`${name} ${place + 1}`} aria-pressed={place === index} onClick={() => select(place)} sx={{ ...choiceSx(place === index), height: 28, minWidth: 28, px: 0.75 }}>{place + 1}</ButtonBase>
          ))}
          {parts.length < MAX_PARTS && (
            <Tooltip title={`Add ${lower}`}>
              <ButtonBase aria-label={`Add ${lower}`} aria-pressed={!part} onClick={() => select(parts.length)} sx={{ ...choiceSx(!part), height: 28, minWidth: 28, px: 0.75 }}><AddIcon sx={{ fontSize: 16 }} /></ButtonBase>
            </Tooltip>
          )}
        </Box>
      )}
      {part ? (
        <Box sx={{ ...settingGridSx('auto'), minHeight: 36 }}>
          <Typography sx={settingLabelSx}>Order</Typography>
          <Box sx={{ display: 'flex', gap: 0.5 }}>
            {([['front', 'In front'], ['back', 'Behind']] as const).map(([order, label]) => (
              <ButtonBase key={order} aria-pressed={part.order === order} onClick={() => change({ order })} sx={choiceSx(part.order === order)}>{label}</ButtonBase>
            ))}
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <RemoveButton label={`Remove ${lower}`} onClick={remove} />
          </Box>
          <Typography sx={settingLabelSx}>Change</Typography>
          <Box sx={{ display: 'flex', gap: 0.5, gridColumn: '2 / -1' }}>
            <FlipButton label={`Flip ${lower}`} isFlipped={part.flip ?? false} onChange={(flip) => change({ flip })} />
            <FlipButton label={`Flip ${lower} vertically`} isVertical isFlipped={part.flipY ?? false} onChange={(flipY) => change({ flipY })} />
            {parts.length > 1 && ([['front', 'Move forward', FlipToFrontIcon], ['back', 'Move backward', FlipToBackIcon]] as const).map(([direction, label, Icon]) => (
              <Tooltip key={direction} title={label}>
                <ButtonBase aria-label={label} onClick={() => move(direction)} sx={{ ...choiceSx(false), px: 0.75, height: 28 }}><Icon sx={{ fontSize: 16 }} /></ButtonBase>
              </Tooltip>
            ))}
          </Box>
          <SheetRow label={name} frame={part.frame} baseFrame={baseFrame} sheet={image ? imageSize(image) : null} onChange={(frame) => change({ frame })} />
          <PositionRow
            caption="Offset" hint="Where the picture is, from the upper left corner of the character" label={name} x={part.offsetX} y={part.offsetY} min={-ACTION_LIMITS.offset} max={LIMIT}
            onChange={({ x = part.offsetX, y = part.offsetY }) => change({ offsetX: x, offsetY: y })}
          />
        </Box>
      ) : (
        <Typography sx={{ ...settingLabelSx, minHeight: 36, display: 'flex', alignItems: 'center' }}>Pick {name === 'Part' ? 'a part' : lower} on the sheet.</Typography>
      )}
      <PartProblem parts={part ? [part] : []} sprites={sprites} images={images} baseFrame={baseFrame} />
    </Box>
  )
}
