import { Box, Checkbox, FormControl, FormControlLabel, InputLabel, MenuItem, Select, Typography } from '@mui/material'
import type { ItemRequirement, ObjectStateDef, ObjectStateTransition, ObjectStateTransitionCondition, TransitionRule } from '../model/types'
import { ItemIdField, type ProjectItems } from '../components/ItemIdField'
import { GAMEPLAY_ITEM_OPTIONS, itemKind } from '../model/gameplayItems'
import { ctrlSx, sectionLabelSx } from './objectInspectorStyles'

const CONDITIONS: Array<{ value: ObjectStateTransitionCondition; label: string }> = [
  { value: 'on_interact', label: 'On interact' },
  { value: 'on_touched', label: 'On touched' },
  { value: 'on_pushed', label: 'On pushed' },
  { value: 'on_trigger', label: 'On trigger' },
]
const NEVER = 'never'
const NO_ITEM = 'none'

type TransitionRules = Record<string, TransitionRule>

type ObjectTransitionRulesProps = {
  stateDefs: ObjectStateDef[]
  /** The transitions of the tile. */
  transitions: ObjectStateTransition[]
  rules: TransitionRules
  isPushable: boolean
  hasListener: boolean
  projectItems: ProjectItems
  onChange: (rules: TransitionRules) => void
}

/** What starts each transition of a placed object, and which item the player needs. */
export function ObjectTransitionRules({ stateDefs, transitions, rules, isPushable, hasListener, projectItems, onChange }: ObjectTransitionRulesProps) {
  const nameOf = (stateId: string) => stateDefs.find((state) => state.id === stateId)?.name ?? 'Unknown state'

  function setRule(transitionId: string, rule: TransitionRule | null) {
    const next = { ...rules }
    if (rule) next[transitionId] = rule
    else delete next[transitionId]
    onChange(next)
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Typography sx={sectionLabelSx}>Transitions</Typography>
      {transitions.map(({ id, fromStateId, toStateId }) => {
        const rule = rules[id]
        const label = `${nameOf(fromStateId)} → ${nameOf(toStateId)}`
        return (
          <Box key={id} sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <FormControl size="small" fullWidth sx={ctrlSx}>
              <InputLabel>{label}</InputLabel>
              <Select
                label={label}
                value={rule?.condition ?? NEVER}
                onChange={({ target }) => {
                  const condition = CONDITIONS.find(({ value }) => value === target.value)?.value
                  setRule(id, condition ? { ...rule, condition } : null)
                }}
              >
                <MenuItem value={NEVER}>Never</MenuItem>
                {/* Only some objects can be pushed. A saved value is shown until it is changed. */}
                {CONDITIONS.filter(({ value }) => value !== 'on_pushed' || isPushable || rule?.condition === value)
                  .map(({ value, label: text }) => <MenuItem key={value} value={value}>{text}</MenuItem>)}
              </Select>
            </FormControl>
            {rule ? <RequirementFields value={rule.requirement} projectItems={projectItems} onChange={(requirement) => setRule(id, { condition: rule.condition, ...(requirement && { requirement }) })} /> : null}
          </Box>
        )
      })}
      {!hasListener && transitions.some(({ id }) => rules[id]?.condition === 'on_trigger') ? (
        <Typography sx={{ fontSize: 12, color: '#8f9baa' }}>"On trigger" needs a trigger ID in "Listens to trigger".</Typography>
      ) : null}
    </Box>
  )
}

function RequirementFields({ value, projectItems, onChange }: { value: ItemRequirement | undefined; projectItems: ProjectItems; onChange: (value: ItemRequirement | undefined) => void }) {
  const saved = value && { itemType: value.item, itemId: value.itemId }
  return (
    <>
      <FormControl size="small" fullWidth sx={ctrlSx}>
        <InputLabel>Required item</InputLabel>
        <Select
          label="Required item"
          value={saved ? itemKind(saved, projectItems.items) : NO_ITEM}
          onChange={({ target }) => onChange(target.value === NO_ITEM ? undefined : { item: target.value, consume: value?.consume ?? true })}
        >
          <MenuItem value={NO_ITEM}>None</MenuItem>
          {GAMEPLAY_ITEM_OPTIONS.map((option) => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
        </Select>
      </FormControl>
      {value && saved ? (
        <ItemIdField value={saved} projectItems={projectItems} sx={ctrlSx} onChange={({ itemType, itemId }) => onChange({ ...value, item: itemType, itemId })} />
      ) : null}
      {value ? (
        <FormControlLabel
          control={<Checkbox size="small" checked={value.consume} onChange={({ target }) => onChange({ ...value, consume: target.checked })} sx={{ p: 0.5 }} />}
          label={<Typography component="span" sx={{ fontSize: 12, color: '#8f9baa' }}>Use up</Typography>}
          sx={{ mx: 0, gap: 0.5 }}
        />
      ) : null}
    </>
  )
}
