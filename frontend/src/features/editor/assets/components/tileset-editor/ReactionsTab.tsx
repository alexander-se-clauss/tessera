import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import { Autocomplete, Box, Button, FormControl, IconButton, InputLabel, MenuItem, Select, TextField, Tooltip, Typography } from '@mui/material'
import { useId, useState } from 'react'
import { type ContactReactions, type ContactResponse, MAX_HIT_POINTS, MAX_TAG_LENGTH, nextContactTag, noReactions } from '../../../model/contactReactions'
import type { TileOverride } from '../types'
import { hintSx, inspectorFieldSx, inspectorSelectSx, sectionLabelSx } from './tilesetEditorStyles'

type State = { id: string; name: string }

/** How objects of the tile react when an item action reaches them. */
export function ReactionsTab({ settings, contactTags, onChange }: {
  settings: TileOverride
  contactTags: string[]
  onChange: (reactions: ContactReactions) => void
}) {
  const reactions = settings.contactReactions ?? noReactions
  const { responses, hitPoints, defeatStateId } = reactions
  const states: State[] = settings.isStateful ? settings.stateDefs ?? [] : []
  const update = (changes: Partial<ContactReactions>) => onChange({ ...reactions, ...changes })
  const setResponse = (index: number, response: ContactResponse) => update({ responses: responses.map((current, i) => (i === index ? response : current)) })
  const usesStates = defeatStateId !== null || responses.some(({ type }) => type === 'switch_state')

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography sx={sectionLabelSx}>Hit by an item</Typography>
        <Button
          size="small"
          startIcon={<AddIcon sx={{ fontSize: '12px !important' }} />}
          onClick={() => update({ responses: [...responses, { contactTag: nextContactTag(reactions, contactTags), type: 'damage' }] })}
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
          states={states}
          onChange={(next) => setResponse(index, next)}
          onRemove={() => update({ responses: responses.filter((_, i) => i !== index) })}
        />
      ))}

      {responses.some(({ type }) => type === 'damage') && (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 1, alignItems: 'start' }}>
          <HitPointsField value={hitPoints} onChange={(value) => update({ hitPoints: value })} />
          <StateSelect label="When defeated" value={defeatStateId} states={states} emptyLabel="Remove object" onChange={(stateId) => update({ defeatStateId: stateId })} />
        </Box>
      )}
      {responses.length > 0 && states.length === 0 && (
        <Typography sx={hintSx}>
          {usesStates ? 'The chosen states have no effect while "Stateful object" is off in the States tab.' : 'To switch to another state, add states in the States tab.'}
        </Typography>
      )}
    </Box>
  )
}

function ResponseRow({ response, otherTags, contactTags, states, onChange, onRemove }: {
  response: ContactResponse
  otherTags: string[]
  contactTags: string[]
  states: State[]
  onChange: (response: ContactResponse) => void
  onRemove: () => void
}) {
  const { contactTag, type } = response
  const labelId = useId()
  const setType = (next: ContactResponse['type']) => {
    if (next !== 'switch_state') onChange({ contactTag, type: next })
    // The first state is the usual one at the start.
    else if (states.length > 0) onChange({ contactTag, type: next, stateId: (states[1] ?? states[0]).id })
  }
  return (
    <Box role="group" aria-label={`Reaction to ${contactTag}`} sx={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 0.8, py: 0.85, pr: 4, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
      <Tooltip title="Delete reaction">
        <IconButton size="small" onClick={onRemove} sx={{ position: 'absolute', top: 8, right: 0, p: 0, color: '#ff7b72', width: 28, height: 28 }}>
          <CloseIcon sx={{ fontSize: 14 }} />
        </IconButton>
      </Tooltip>
      <TagField value={contactTag} otherTags={otherTags} options={[...new Set(contactTags)].filter((tag) => !otherTags.includes(tag))} onChange={(tag) => onChange({ ...response, contactTag: tag })} />
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 1, alignItems: 'end' }}>
        <FormControl variant="standard" size="small" fullWidth>
          <InputLabel id={labelId}>Reaction</InputLabel>
          <Select labelId={labelId} value={type} onChange={(event) => setType(event.target.value as ContactResponse['type'])} sx={inspectorSelectSx}>
            <MenuItem value="ignore">Ignore</MenuItem>
            <MenuItem value="damage">Take damage</MenuItem>
            <MenuItem value="switch_state" disabled={states.length === 0}>Switch state</MenuItem>
          </Select>
        </FormControl>
        {response.type === 'switch_state' && (
          <StateSelect label="State" value={response.stateId} states={states} onChange={(stateId) => { if (stateId) onChange({ ...response, stateId }) }} />
        )}
      </Box>
    </Box>
  )
}

/**
 * Only valid input is saved. Leaving the field shows the saved value again, and so does a change from elsewhere, for
 * example when a row is deleted and the next one takes its place.
 */
function useDraftText(saved: string) {
  const [draft, setDraft] = useState<{ text: string; saved: string } | null>(null)
  const isEditing = draft?.saved === saved
  return {
    text: isEditing ? draft.text : saved,
    isEditing,
    /** `value` is what this input saves, or null if it is not valid. */
    setText: (text: string, value: string | null) => setDraft({ text, saved: value ?? saved }),
    reset: () => setDraft(null),
  }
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
          variant="standard"
          size="small"
          label="Contact tag"
          error={problem !== null}
          helperText={problem}
          slotProps={{ ...slotProps, htmlInput: { ...slotProps.htmlInput, maxLength: MAX_TAG_LENGTH } }}
          sx={inspectorFieldSx}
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
      variant="standard"
      size="small"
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
      sx={inspectorFieldSx}
    />
  )
}

function StateSelect({ label, value, states, emptyLabel, onChange }: {
  label: string
  value: string | null
  states: State[]
  /** Offers to choose no state. */
  emptyLabel?: string
  onChange: (stateId: string | null) => void
}) {
  const labelId = useId()
  return (
    <FormControl variant="standard" size="small" fullWidth>
      <InputLabel id={labelId} shrink>{label}</InputLabel>
      <Select labelId={labelId} displayEmpty value={value ?? ''} onChange={(event) => onChange(event.target.value || null)} sx={inspectorSelectSx}>
        {emptyLabel && <MenuItem value="">{emptyLabel}</MenuItem>}
        {states.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
        {value && !states.some(({ id }) => id === value) && <MenuItem value={value}>State is off</MenuItem>}
      </Select>
    </FormControl>
  )
}
