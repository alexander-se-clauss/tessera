import { Box, Checkbox, FormControlLabel, MenuItem, TextField, Typography } from '@mui/material'
import type { ItemRequirement, ObjectInstanceProperties, ObjectStateTransition, ObjectStateTransitionCondition, TransitionRule } from '../model/types'
import { ItemTypeLabel } from '../components/GameItemIcon'
import { ItemIdField, type ProjectItems } from '../components/ItemIdField'
import { GAMEPLAY_ITEM_OPTIONS } from '../model/gameplayItems'
import { ruleFor, withTransitionRule } from '../model/objectTransitions'
import { hintSx, sectionLabelSx } from './objectInspectorStyles'

const CONDITIONS: Array<{ value: ObjectStateTransitionCondition; label: string }> = [
  { value: 'on_interact', label: 'On interact' },
  { value: 'on_touched', label: 'On touched' },
  { value: 'on_pushed', label: 'On pushed' },
  { value: 'on_trigger', label: 'On trigger' },
]
const NEVER = 'never'
const NO_ITEM = 'none'

type ObjectTransitionRulesProps = {
  /** The transitions of the tile. At least one. */
  transitions: ObjectStateTransition[]
  draft: ObjectInstanceProperties
  isPushable: boolean
  projectItems: ProjectItems
  /** Receives the complete next draft. */
  onChange: (next: ObjectInstanceProperties) => void
}

/** What starts the transitions of a placed object, and which item the player needs. */
export function ObjectTransitionRules({ transitions, draft, isPushable, projectItems, onChange }: ObjectTransitionRulesProps) {
  const { transitionRule } = draft

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Typography sx={sectionLabelSx}>Transitions</Typography>
      <Typography sx={hintSx}>{transitions.length === 1 ? '1 transition' : `${transitions.length} transitions`}</Typography>
      <RuleFields rule={transitionRule} isPushable={isPushable} projectItems={projectItems} onChange={(rule) => onChange(withTransitionRule(draft, rule))} />
      {!draft.listener && transitionRule?.condition === 'on_trigger' ? (
        <Typography sx={hintSx}>"On trigger" needs a trigger ID in "Listens to trigger".</Typography>
      ) : null}
    </Box>
  )
}

function RuleFields({ rule, isPushable, projectItems, onChange }: { rule: TransitionRule | undefined; isPushable: boolean; projectItems: ProjectItems; onChange: (rule: TransitionRule | undefined) => void }) {
  return (
    <>
      <TextField
        select label="Condition" fullWidth
        value={rule?.condition ?? NEVER}
        onChange={({ target }) => {
          const condition = CONDITIONS.find(({ value }) => value === target.value)?.value
          onChange(condition && ruleFor(condition, rule?.requirement))
        }}
      >
        <MenuItem value={NEVER}>Never</MenuItem>
        {/* Only some objects can be pushed. A saved value is shown until it is changed. */}
        {CONDITIONS.filter(({ value }) => value !== 'on_pushed' || isPushable || rule?.condition === value)
          .map(({ value, label }) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
      </TextField>
      {rule ? (
        <RequirementFields value={rule.requirement} projectItems={projectItems} onChange={(requirement) => onChange(ruleFor(rule.condition, requirement))} />
      ) : null}
      {rule?.condition === 'on_trigger' && rule.requirement ? (
        <Typography sx={hintSx}>The player needs it when the trigger arrives.</Typography>
      ) : null}
    </>
  )
}

function RequirementFields({ value, projectItems, onChange }: { value: ItemRequirement | undefined; projectItems: ProjectItems; onChange: (value: ItemRequirement | undefined) => void }) {
  const saved = value && { itemType: value.item, itemId: value.itemId }
  return (
    <>
      <TextField
        select label="Required item" fullWidth
        value={value?.item ?? NO_ITEM}
        onChange={({ target }) => onChange(target.value === NO_ITEM ? undefined : { item: target.value, consume: value?.consume ?? true })}
      >
        <MenuItem value={NO_ITEM}>None</MenuItem>
        {GAMEPLAY_ITEM_OPTIONS.map((option) => <MenuItem key={option.value} value={option.value}><ItemTypeLabel option={option} /></MenuItem>)}
      </TextField>
      {value && saved ? (
        <ItemIdField value={saved} projectItems={projectItems} onChange={({ itemType, itemId }) => onChange({ ...value, item: itemType, itemId })} />
      ) : null}
      {value ? (
        <FormControlLabel
          control={<Checkbox checked={value.consume} onChange={({ target }) => onChange({ ...value, consume: target.checked })} />}
          label="Use up"
        />
      ) : null}
    </>
  )
}
