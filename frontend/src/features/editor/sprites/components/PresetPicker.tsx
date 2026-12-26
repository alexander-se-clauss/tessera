import { inspectorFieldSx } from '../../components/assetDialogStyles'
import { dialogPrimaryButtonSx, dialogSecondaryButtonSx } from '../../components/dialogButtonStyles'
import { useState } from 'react'
import CloseIcon from '@mui/icons-material/Close'
import { Box, Button, ButtonBase, IconButton, TextField, Tooltip, Typography } from '@mui/material'
import { FACINGS, type Facing } from '../../model/spriteActions'
import type { SpriteState, SpriteStateTag } from '../types/sprite'
import { choiceSx, sectionLabelSx } from './action/actionStyles'

const directional: SpriteStateTag[] = ['walk', 'run', 'push', 'carry', 'climb', 'swim', 'hurt']
const single: SpriteStateTag[] = ['idle', 'jump', 'fall', 'die', 'sit', 'sleep']

type Props = {
  existingNames: string[]
  onAdd: (states: SpriteState[]) => void
  onAddAction: (name: string) => void
  onClose: () => void
}

export default function PresetPicker({ existingNames, onAdd, onAddAction, onClose }: Props) {
  const [preset, setPreset] = useState<SpriteStateTag | null>(null)
  const [directions, setDirections] = useState<Facing[]>([])
  const [custom, setCustom] = useState('')
  const name = custom.trim()
  const available = (tag: string) => FACINGS.filter(side => !existingNames.includes(`${tag}_${side}`))
  const isDirectional = preset && directional.includes(preset)
  const names = preset
    ? isDirectional ? directions.map(side => `${preset}_${side}`) : [preset]
    : name && !existingNames.includes(name) ? [name] : []

  function add() {
    if (!names.length) return
    onAdd(names.map(name => ({ id: crypto.randomUUID(), name, tag: preset ?? 'custom', frames: [] })))
    onClose()
  }

  function choices(tags: SpriteStateTag[]) {
    return (
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 0.5 }}>
        {tags.map(tag => (
          <ButtonBase
            key={tag} aria-pressed={preset === tag}
            disabled={directional.includes(tag) ? !available(tag).length : existingNames.includes(tag)}
            onClick={() => { setCustom(''); setPreset(tag); setDirections([]) }}
            sx={{ ...choiceSx(preset === tag), '&:disabled': { opacity: 0.35 } }}
          >
            {tag}
          </ButtonBase>
        ))}
      </Box>
    )
  }

  return (
    <Box
      role="region" aria-label="Add animation"
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onClose()
        }
      }}
      sx={{ p: 2, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.5, '& > *': { flexShrink: 0 } }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>Add animation</Typography>
        <Tooltip title="Close (Esc)" describeChild>
          <IconButton aria-label="Close animation picker" size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
        </Tooltip>
      </Box>
      <TextField
        autoFocus variant="standard" sx={inspectorFieldSx} fullWidth size="small" placeholder="State name" label="Custom state or action"
        value={custom} onChange={event => { setCustom(event.target.value); setPreset(null); setDirections([]) }}
        onKeyDown={event => { if (event.key === 'Enter' && name) add() }}
      />
      {name ? (
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {existingNames.includes(name) ? 'This state already exists. ' : ''}
          Choose an action for timed poses with held art.
        </Typography>
      ) : (
        <>
          <Typography sx={sectionLabelSx}>Directional</Typography>
          {choices(directional)}
          {preset && isDirectional && (
            <Box role="group" aria-label="Directions">
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0.5 }}>
                {FACINGS.map(side => {
                  const active = directions.includes(side)
                  return (
                    <ButtonBase
                      key={side} aria-pressed={active} disabled={!available(preset).includes(side)}
                      onClick={() => setDirections(active ? directions.filter(dir => dir !== side) : [...directions, side])}
                      sx={{ ...choiceSx(active), px: 0.5, textTransform: 'capitalize', '&:disabled': { opacity: 0.35 } }}
                    >
                      {side}
                    </ButtonBase>
                  )
                })}
              </Box>
              <Button size="small" onClick={() => setDirections(available(preset))}>Select all available</Button>
            </Box>
          )}
          <Typography sx={sectionLabelSx}>Single state</Typography>
          {choices(single)}
        </>
      )}
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
        {name && <Button sx={dialogSecondaryButtonSx} onClick={() => { onAddAction(name); onClose() }}>Add as action</Button>}
        <Tooltip title={name && names.length ? 'Add (Enter)' : ''} describeChild>
          <Button sx={dialogPrimaryButtonSx} disabled={!names.length} onClick={add}>
            {preset && names.length ? `Add ${names.length} state${names.length > 1 ? 's' : ''}` : 'Add'}
          </Button>
        </Tooltip>
      </Box>
    </Box>
  )
}
