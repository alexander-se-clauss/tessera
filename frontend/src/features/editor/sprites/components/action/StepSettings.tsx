import CloseIcon from '@mui/icons-material/Close'
import FlipIcon from '@mui/icons-material/Flip'
import { Box, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material'
import type { SpriteActionStep } from '../../../model/spriteActions'
import { ACTION_LIMITS } from '../../model/actionDraft'
import { StepperField } from '../state-detail/StepperField'
import { choiceSx, sectionLabelSx, settingLabelSx } from './actionStyles'

type StepSettingsProps = {
  step: SpriteActionStep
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

export function StepSettings({ step, artProblem, onChange, onRemove }: StepSettingsProps) {
  const { body, flipBody = false, held } = step
  const limit = ACTION_LIMITS.offset
  const changeArt = (changes: Partial<NonNullable<typeof held>>) => { if (held) onChange({ held: { ...held, ...changes } }) }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography sx={sectionLabelSx}>Step settings</Typography>
        <RemoveButton label="Delete step" onClick={onRemove} />
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: '60px minmax(0, 1fr) auto', columnGap: 1.25, rowGap: 1, alignItems: 'center', minHeight: 36 }}>
        <Typography sx={settingLabelSx}>Duration</Typography>
        <StepperField label="Step duration" value={step.duration} min={1} max={ACTION_LIMITS.duration} onChange={(duration) => onChange({ duration })} />
        <Typography sx={settingLabelSx}>ms</Typography>

        <Typography sx={settingLabelSx}>Pose</Typography>
        <Typography sx={{ fontSize: 13 }}>{body ? 'Own frame' : 'Idle pose'}</Typography>
        {body ? (
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <FlipButton label="Flip pose" isFlipped={flipBody} onChange={(value) => onChange({ flipBody: value })} />
            <RemoveButton label="Remove pose" onClick={() => onChange({ body: null, flipBody: false })} />
          </Box>
        ) : <Box />}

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
            <Typography sx={settingLabelSx}>Offset</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 1.25 }}>
              <StepperField label="Held art X" value={held.offsetX} min={-limit} max={limit} onChange={(offsetX) => changeArt({ offsetX })} />
              <StepperField label="Held art Y" value={held.offsetY} min={-limit} max={limit} onChange={(offsetY) => changeArt({ offsetY })} />
            </Box>
            <Typography sx={settingLabelSx}>px</Typography>

            <Typography sx={settingLabelSx}>Order</Typography>
            <Box sx={{ display: 'flex', gap: 0.5, gridColumn: '2 / -1' }}>
              {([['front', 'In front'], ['back', 'Behind']] as const).map(([order, label]) => (
                <ButtonBase key={order} aria-pressed={held.order === order} onClick={() => changeArt({ order })} sx={choiceSx(held.order === order)}>{label}</ButtonBase>
              ))}
            </Box>
          </>
        )}
      </Box>
    </Box>
  )
}
