import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import { Autocomplete, Box, Button, Checkbox, FormControlLabel, IconButton, MenuItem, TextField, Tooltip, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { DropFields } from '../../../components/DropFields'
import { IconLabel } from '../../../components/IconLabel'
import { ResetBehaviorField } from '../../../components/ResetBehaviorField'
import { useDraftText } from '../../../hooks/useDraftText'
import { type ContactReactions, type ContactResponse, isDestructible, MAX_HIT_POINTS, MAX_TAG_LENGTH, nextContactTag, noReactions } from '../../../model/contactReactions'
import { type DropChances, NO_DROPS } from '../../../model/drops'
import { tileResetBehavior } from '../../../model/resetBehavior'
import type { Tileset } from '../../../model/types'
import type { ObjectStateDraftDef, TileOverride } from '../types'
import { DestructionEffectFields, type EffectTarget } from './DestructionEffectFields'
import { hintSx, sectionLabelSx } from './tilesetEditorStyles'

type PictureOf = (state: ObjectStateDraftDef) => ReactNode

/** How objects of the tile react when an item action reaches them. */
export function ReactionsTab({ settings, contactTags, sprites, effectTarget, pictureOf, onChange, onChangeDrops }: {
  settings: TileOverride
  contactTags: string[]
  /** All sprites of the project. */
  sprites: Tileset[]
  effectTarget: EffectTarget
  /** What the object looks like in a state. */
  pictureOf: PictureOf
  onChange: (reactions: ContactReactions) => void
  onChangeDrops: (drops: DropChances) => void
}) {
  const reactions = settings.contactReactions ?? noReactions
  const { responses, hitPoints, defeatStateId } = reactions
  const states: ObjectStateDraftDef[] = settings.isStateful ? settings.stateDefs ?? [] : []
  const destructible = isDestructible(reactions)
  // Stores what an older tile only implies, so that removing its last damage does not change it.
  const update = (changes: Partial<ContactReactions>) => onChange({ ...reactions, destructible, ...changes })
  const outcome = states.find(({ id }) => id === defeatStateId)
  const destroys = responses.some(({ type }) => type === 'damage' || type === 'destroy')
  const setResponse = (index: number, response: ContactResponse) => update({ responses: responses.map((current, i) => (i === index ? response : current)) })
  const usesStates = (destructible && defeatStateId !== null) || responses.some(({ type }) => type === 'switch_state')

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
      <FormControlLabel
        control={<Checkbox checked={destructible} onChange={(event) => update({ destructible: event.target.checked })} />}
        label="Destructible"
      />
      {destructible && (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 1, alignItems: 'start' }}>
          <HitPointsField value={hitPoints} onChange={(value) => update({ hitPoints: value })} />
          <StateSelect label="When destroyed" value={defeatStateId} states={states} pictureOf={pictureOf} emptyLabel="Empty" helperText={outcome && (outcome.absent ? 'No sprite' : outcome.collision === 'solid' ? 'Solid' : 'Passable')} onChange={(stateId) => update({ defeatStateId: stateId })} />
        </Box>
      )}
      {destructible && !destroys && <Typography sx={hintSx}>Nothing destroys this object yet. Add a contact tag that damages or destroys it.</Typography>}
      {destructible && (
        <>
          <Typography sx={sectionLabelSx}>Destruction effect</Typography>
          <DestructionEffectFields value={reactions.destructionEffect ?? null} sprites={sprites} target={effectTarget} onChange={(destructionEffect) => update({ destructionEffect: destructionEffect ?? undefined })} />
          <Typography sx={sectionLabelSx}>Reset</Typography>
          <ResetBehaviorField destructible value={tileResetBehavior(reactions)} onChange={(resetBehavior) => update({ resetBehavior })} />
          <Typography sx={sectionLabelSx}>Drops</Typography>
          <DropFields value={settings.drops ?? NO_DROPS} onChange={onChangeDrops} />
        </>
      )}
      {!destructible && destroys && <Typography sx={hintSx}>Damage and destruction have no effect while "Destructible" is off.</Typography>}

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography sx={sectionLabelSx}>Hit by an item</Typography>
        <Button
          size="small"
          startIcon={<AddIcon sx={{ fontSize: '12px !important' }} />}
          onClick={() => update({ responses: [...responses, { contactTag: nextContactTag(reactions, contactTags), type: destructible ? 'damage' : 'ignore' }] })}
          sx={{ fontSize: 11, py: 0.25, px: 0.75, minWidth: 0, color: '#5d9eff', lineHeight: 1.4 }}
        >
          Add
        </Button>
      </Box>
      <Typography sx={hintSx}>
        {responses.length === 0 ? 'Items have no effect on this object. Add a contact tag to change that.' : 'Contact tags that are not listed have no effect.'}
      </Typography>

      {responses.map((response, index) => (
        <ResponseRow
          key={index}
          response={response}
          otherTags={responses.flatMap(({ contactTag }, i) => (i === index ? [] : [contactTag]))}
          contactTags={contactTags}
          destructible={destructible}
          states={states}
          pictureOf={pictureOf}
          onChange={(next) => setResponse(index, next)}
          onRemove={() => update({ responses: responses.filter((_, i) => i !== index) })}
        />
      ))}

      {(destructible || responses.length > 0) && states.length === 0 && (
        <Typography sx={hintSx}>
          {usesStates ? 'The chosen states have no effect while "Stateful object" is off in the States tab.' : 'To switch to another state, add states in the States tab.'}
        </Typography>
      )}
    </Box>
  )
}

function ResponseRow({ response, otherTags, contactTags, destructible, states, pictureOf, onChange, onRemove }: {
  response: ContactResponse
  otherTags: string[]
  contactTags: string[]
  destructible: boolean
  states: ObjectStateDraftDef[]
  pictureOf: PictureOf
  onChange: (response: ContactResponse) => void
  onRemove: () => void
}) {
  const { contactTag, type } = response
  const setType = (next: ContactResponse['type']) => {
    if (next !== 'switch_state') onChange({ contactTag, type: next })
    // The first state is the usual one at the start.
    else if (states.length > 0) onChange({ contactTag, type: next, stateId: (states[1] ?? states[0]).id })
  }
  return (
    <Box role="group" aria-label={`Reaction to ${contactTag}`} sx={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 1.5, py: 0.85, pr: 4, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
      <Tooltip title="Delete reaction">
        <IconButton size="small" onClick={onRemove} sx={{ position: 'absolute', top: 8, right: 0, p: 0, color: '#ff7b72', width: 28, height: 28 }}>
          <CloseIcon sx={{ fontSize: 14 }} />
        </IconButton>
      </Tooltip>
      <TagField value={contactTag} otherTags={otherTags} options={[...new Set(contactTags)].filter((tag) => !otherTags.includes(tag))} onChange={(tag) => onChange({ ...response, contactTag: tag })} />
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 1, alignItems: 'end' }}>
        <TextField select label="Reaction" fullWidth value={type} onChange={(event) => setType(event.target.value as ContactResponse['type'])}>
          <MenuItem value="ignore">Ignore</MenuItem>
          <MenuItem value="damage" disabled={!destructible}>Take damage</MenuItem>
          <MenuItem value="destroy" disabled={!destructible}>Destroy</MenuItem>
          <MenuItem value="switch_state" disabled={states.length === 0}>Switch state</MenuItem>
        </TextField>
        {response.type === 'switch_state' && (
          <StateSelect label="State" value={response.stateId} states={states} pictureOf={pictureOf} onChange={(stateId) => { if (stateId) onChange({ ...response, stateId }) }} />
        )}
      </Box>
    </Box>
  )
}

function TagField({ value, otherTags, options, onChange }: { value: string; otherTags: string[]; options: string[]; onChange: (tag: string) => void }) {
  const draft = useDraftText(value)
  const problemOf = (tag: string) => (tag === '' ? 'Enter a contact tag.' : otherTags.includes(tag) ? 'This tag already has a reaction.' : null)
  const problem = draft.isEditing ? problemOf(draft.text.trim()) : null
  return (
    <Autocomplete
      freeSolo
      disableClearable
      options={options}
      value={value}
      inputValue={draft.text}
      onInputChange={(_event, text, reason) => {
        if (reason === 'reset') return
        const tag = text.trim()
        const isValid = !problemOf(tag)
        draft.setText(text, isValid ? tag : null)
        if (isValid && tag !== value) onChange(tag)
      }}
      onBlur={draft.reset}
      renderInput={({ slotProps, ...params }) => (
        <TextField
          {...params}
          label="Contact tag"
          error={problem !== null}
          helperText={problem}
          slotProps={{ ...slotProps, htmlInput: { ...slotProps.htmlInput, maxLength: MAX_TAG_LENGTH } }}
        />
      )}
    />
  )
}

function HitPointsField({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const draft = useDraftText(String(value))
  const isValid = (text: string) => /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= MAX_HIT_POINTS
  const hasError = !isValid(draft.text)
  return (
    <TextField
      type="number"
      label="Hit points"
      value={draft.text}
      error={hasError}
      helperText={hasError ? `Enter 1 to ${MAX_HIT_POINTS}.` : undefined}
      onChange={({ target }) => {
        const points = isValid(target.value) ? Number(target.value) : null
        draft.setText(target.value, points === null ? null : String(points))
        if (points !== null) onChange(points)
      }}
      onBlur={draft.reset}
      slotProps={{ htmlInput: { min: 1, max: MAX_HIT_POINTS } }}
    />
  )
}

function StateSelect({ label, value, states, pictureOf, emptyLabel, helperText, onChange }: {
  label: string
  value: string | null
  states: ObjectStateDraftDef[]
  pictureOf: PictureOf
  /** Offers to choose no state. */
  emptyLabel?: string
  helperText?: string
  onChange: (stateId: string | null) => void
}) {
  return (
    <TextField select label={label} helperText={helperText} fullWidth value={value ?? ''} onChange={(event) => onChange(event.target.value || null)} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
      {emptyLabel && <MenuItem value="">{emptyLabel}</MenuItem>}
      {states.map((state) => <MenuItem key={state.id} value={state.id}><IconLabel icon={pictureOf(state)} size={20}>{state.name}</IconLabel></MenuItem>)}
      {value && !states.some(({ id }) => id === value) && <MenuItem value={value}>State is off</MenuItem>}
    </TextField>
  )
}
