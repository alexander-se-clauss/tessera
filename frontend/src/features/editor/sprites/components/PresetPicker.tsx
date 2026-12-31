import { dialogPrimaryButtonSx } from '../../components/dialogButtonStyles'
import { useState } from 'react'
import CloseIcon from '@mui/icons-material/Close'
import { Box, Button, ButtonBase, IconButton, TextField, Tooltip, Typography } from '@mui/material'
import { FACINGS } from '../../model/spriteActions'
import type { SpriteCategory, SpriteState, SpriteStateTag } from '../types/sprite'
import { choiceSx, sectionLabelSx } from './action/actionStyles'

const directional: SpriteStateTag[] = ['walk', 'run', 'push', 'carry', 'climb', 'swim', 'hurt']
const single: SpriteStateTag[] = ['idle', 'jump', 'fall', 'die', 'drown', 'sit', 'sleep']
const effects = ['break', 'burst', 'smoke', 'sparkle', 'splash', 'fire'] as const

type Preset = SpriteStateTag | typeof effects[number]
const isDirectional = (preset: Preset) => directional.some((tag) => tag === preset)
/** Effects are chosen by their state, so their presets are only names. */
const tagOf = (preset: Preset | null) => [...directional, ...single].find((tag) => tag === preset) ?? 'custom'

type Props = {
  kind: 'state' | 'action'
  category: SpriteCategory
  existingNames: string[]
  onAdd: (states: SpriteState[]) => void
  onAddAction: (name: string) => void
  onClose: () => void
}

export default function PresetPicker({ kind, category, existingNames, onAdd, onAddAction, onClose }: Props) {
  const [preset, setPreset] = useState<Preset | null>(null)
  const [custom, setCustom] = useState('')
  const action = kind === 'action'
  const title = action ? 'Add action' : 'Add state'
  const name = custom.trim()
  /** The states that the preset still adds. A directional one has a state for each direction. */
  const missing = (tag: Preset) => (isDirectional(tag) ? FACINGS.map(side => `${tag}_${side}`) : [tag])
    .filter(name => !existingNames.includes(name))
  const names = preset
    ? missing(preset)
    : name && (action || !existingNames.includes(name)) ? [name] : []

  const isPartlyAdded = preset && isDirectional(preset) && names.length < FACINGS.length
  const submitLabel = action ? 'Create action' : isPartlyAdded ? 'Add missing directions' : preset ? `Add ${preset}` : 'Add'

  function add() {
    if (!names.length) return
    if (action) onAddAction(name)
    else onAdd(names.map(name => ({ id: crypto.randomUUID(), name, tag: tagOf(preset), frames: [] })))
    onClose()
  }

  function choices(tags: readonly Preset[]) {
    return (
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 0.5 }}>
        {tags.map(tag => (
          <ButtonBase
            key={tag} aria-pressed={preset === tag}
            disabled={!missing(tag).length}
            onClick={() => { setCustom(''); setPreset(tag) }}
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
      role="region" aria-label={title}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onClose()
        }
      }}
      sx={{ p: 2, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.5, '& > *': { flexShrink: 0 } }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{title}</Typography>
        <Tooltip title="Close (Esc)" describeChild>
          <IconButton aria-label="Close animation picker" size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
        </Tooltip>
      </Box>
      <TextField
        autoFocus fullWidth placeholder={action ? 'Action name' : 'State name'} label={action ? 'New action name' : 'Custom state name'}
        value={custom} onChange={event => { setCustom(event.target.value); setPreset(null) }}
        onKeyDown={event => { if (event.key === 'Enter' && name) add() }}
      />
      {!action && name && existingNames.includes(name) && (
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>This state already exists.</Typography>
      )}
      {!action && !name && category === 'effect' && choices(effects)}
      {!action && !name && category === 'character' && (
        <>
          <Typography sx={sectionLabelSx}>Directional</Typography>
          {choices(directional)}
          <Typography sx={sectionLabelSx}>Single state</Typography>
          {choices(single)}
        </>
      )}
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
        <Tooltip title={name && names.length ? `${submitLabel} (Enter)` : ''} describeChild>
          <Button sx={dialogPrimaryButtonSx} disabled={!names.length} onClick={add}>
            {submitLabel}
          </Button>
        </Tooltip>
      </Box>
    </Box>
  )
}
