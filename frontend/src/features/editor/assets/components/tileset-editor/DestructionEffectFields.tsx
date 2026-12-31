import { Box, Button, MenuItem, TextField, Typography } from '@mui/material'
import { useEffect, useMemo, useRef, useState } from 'react'
import { WholeNumberField } from '../../../components/actor-settings/SettingFields'
import { SpriteLabel } from '../../../components/actor-settings/SpriteLabel'
import { selectableSprites, toSpriteOptions } from '../../../components/actor-settings/spriteOptions'
import { dialogSecondaryButtonSx } from '../../../components/dialogButtonStyles'
import { requestErrorMessage } from '../../../model/requestErrorMessage'
import { spriteCategory, type SpriteDefinition } from '../../../model/sprite'
import type { ExtractedTile, Tileset } from '../../../model/types'
import { effectCopy, effectFrames, MAX_EFFECT_OFFSET, type VisualEffect } from '../../../model/visualEffects'
import { useCreateTilesetMutation } from '../../../tilesets'
import type { TileOverride } from '../types'
import { EffectPreview } from './EffectPreview'
import { hintSx } from './tilesetEditorStyles'

/** The tile that is shown behind the effect. */
export type EffectTarget = { tile: ExtractedTile; tileWidth: number; tileHeight: number; settings: TileOverride }

const playableStates = (sprite: SpriteDefinition) => sprite.states.filter(({ id }) => effectFrames(sprite, id).length > 0)

/** Creates an effect sprite from the character sprite of an effect and uses it instead. */
function useEffectCopy(props: { value: VisualEffect | null; tileId: number; onChange: (effect: VisualEffect) => void }) {
  const [createTileset] = useCreateTilesetMutation()
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Other settings of the tile can change during the request. Null after unmounting. */
  const latest = useRef<typeof props | null>(null)
  useEffect(() => {
    latest.current = props
    return () => { latest.current = null }
  })

  const create = async (sprite: Tileset) => {
    const { value: replaced, tileId } = props
    setIsCreating(true)
    setError(null)
    try {
      const created = await createTileset({ projectId: sprite.projectId, body: effectCopy(sprite) }).unwrap()
      const current = latest.current
      // Another tile can be selected by then, or another effect.
      if (current?.value && current.tileId === tileId && current.value.spriteId === replaced?.spriteId && current.value.stateId === replaced.stateId) {
        current.onChange({ ...current.value, spriteId: created.id })
      }
    } catch (reason) {
      setError(requestErrorMessage('Could not create the effect sprite.', reason))
    }
    setIsCreating(false)
  }
  return { create, isCreating, error }
}

/** Which state of a sprite is shown once where an object of the tile is destroyed. */
export function DestructionEffectFields({ value, sprites, target, onChange }: {
  value: VisualEffect | null
  /** All sprites of the project. */
  sprites: Tileset[]
  target: EffectTarget
  onChange: (effect: VisualEffect | null) => void
}) {
  const options = useMemo(() => toSpriteOptions(sprites).map((option) => ({ ...option, states: playableStates(option.sprite) })), [sprites])
  const definitions = useMemo(() => options.map(({ sprite }) => sprite), [options])
  const chosen = options.find(({ id }) => id === value?.spriteId)
  const offered = selectableSprites(options, 'effect', value?.spriteId)
  /** An effect from before there were effect sprites. It is still shown in the game. */
  const isOutdated = !!chosen && spriteCategory(chosen.tileset) !== 'effect'
  const isPlayable = !!value && !!chosen?.states.some(({ id }) => id === value.stateId)

  const chooseSprite = (id: string) => {
    const [state] = options.find((option) => option.id === Number(id))?.states ?? []
    if (!id) onChange(null)
    else if (state && Number(id) !== value?.spriteId) onChange({ spriteId: Number(id), stateId: state.id, offsetX: value?.offsetX ?? 0, offsetY: value?.offsetY ?? 0 })
  }

  const copy = useEffectCopy({ value, tileId: target.tile.id, onChange })

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 1, alignItems: 'start' }}>
        <TextField
          select label="Effect" fullWidth value={value?.spriteId ?? ''} error={!!value && !chosen}
          helperText={value && !chosen ? 'This sprite no longer exists.' : isOutdated ? 'This is a character sprite.' : offered.length === 0 ? 'Import an effect sprite first.' : undefined}
          onChange={({ target }) => chooseSprite(String(target.value))}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
        >
          <MenuItem value="">None</MenuItem>
          {offered.map(({ id, name, previewFrame, states }) => <MenuItem key={id} value={id} disabled={states.length === 0}><SpriteLabel name={name} frame={previewFrame} /></MenuItem>)}
          {value && !chosen && <MenuItem value={value.spriteId}>Deleted sprite</MenuItem>}
        </TextField>
        {value && chosen && (
          <TextField
            select label="Effect state" fullWidth value={value.stateId} error={!isPlayable}
            helperText={isPlayable ? undefined : 'This state has no frames.'}
            onChange={({ target }) => onChange({ ...value, stateId: target.value })}
          >
            {chosen.states.filter(({ id }) => !isOutdated || id === value.stateId).map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
            {!isPlayable && <MenuItem value={value.stateId}>Missing state</MenuItem>}
          </TextField>
        )}
      </Box>
      {isOutdated && (
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}>
          <Typography sx={hintSx}>The effect still works. Choose an effect sprite instead{isPlayable ? ', or create one with the same animations. The character sprite stays as it is.' : '.'}</Typography>
          {isPlayable && <Button disabled={copy.isCreating} onClick={() => void copy.create(chosen.tileset)} sx={dialogSecondaryButtonSx}>Create effect copy</Button>}
          {copy.error && <Typography role="alert" sx={{ fontSize: 12, color: 'error.main' }}>{copy.error}</Typography>}
        </Box>
      )}
      {value && (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 1, alignItems: 'start' }}>
          <WholeNumberField label="Effect offset X" shortLabel="X" unit="px" value={value.offsetX} min={-MAX_EFFECT_OFFSET} max={MAX_EFFECT_OFFSET} onChange={(offsetX) => onChange({ ...value, offsetX })} />
          <WholeNumberField label="Effect offset Y" shortLabel="Y" unit="px" value={value.offsetY} min={-MAX_EFFECT_OFFSET} max={MAX_EFFECT_OFFSET} onChange={(offsetY) => onChange({ ...value, offsetY })} />
        </Box>
      )}
      {value && chosen && isPlayable && <EffectPreview key={`${value.spriteId} ${value.stateId}`} effect={value} sprite={chosen.sprite} sprites={definitions} target={target} />}
    </Box>
  )
}
