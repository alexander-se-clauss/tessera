import { Box, Button, Checkbox, FormControl, FormControlLabel, InputLabel, MenuItem, Select, Typography } from '@mui/material'
import type { ItemRequirement, ObjectInstanceProperties, ObjectStateDef, ObjectStateTransition, ObjectStateTransitionCondition, TransitionRule } from '../model/types'
import { ItemIdField, type ProjectItems } from '../components/ItemIdField'
import { miniActionSx } from '../components/miniActionSx'
import { GAMEPLAY_ITEM_OPTIONS, itemKind } from '../model/gameplayItems'
import { hasDifferentRules, ruleFor, transitionRuleOf, withTransitionRule } from '../model/objectTransitions'
import { ctrlSx, hintSx, sectionLabelSx } from './objectInspectorStyles'

const CONDITIONS: Array<{ value: ObjectStateTransitionCondition; label: string }> = [
  { value: 'on_interact', label: 'On interact' },
  { value: 'on_touched', label: 'On touched' },
  { value: 'on_pushed', label: 'On pushed' },
  { value: 'on_trigger', label: 'On trigger' },
]
const NEVER = 'never'
const NO_ITEM = 'none'
const actionSx = { ...miniActionSx, alignSelf: 'flex-start' }

type ObjectTransitionRulesProps = {
  stateDefs: ObjectStateDef[]
  /** The transitions of the tile. At least one. */
  transitions: ObjectStateTransition[]
  draft: ObjectInstanceProperties
  isPushable: boolean
  projectItems: ProjectItems
  /** Receives the complete next draft. */
  onChange: (next: ObjectInstanceProperties) => void
}

/** What starts the transitions of a placed object, and which item the player needs. */
export function ObjectTransitionRules({ stateDefs, transitions, draft, isPushable, projectItems, onChange }: ObjectTransitionRulesProps) {
  const nameOf = (stateId: string) => stateDefs.find((state) => state.id === stateId)?.name ?? 'Unknown state'
  const rules = transitions.map(({ id }) => transitionRuleOf(draft, id))
  const isMixed = hasDifferentRules(draft, transitions)
  const setRule = (rule: TransitionRule | undefined) => onChange(withTransitionRule(draft, rule))

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Typography sx={sectionLabelSx}>Transitions</Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: isMixed ? 1 : 0.5 }}>
        {transitions.map(({ id, fromStateId, toStateId }, index) => (
          <Box key={id}>
            <Typography sx={{ fontSize: 12, color: '#d6dee8' }}>{`${nameOf(fromStateId)} → ${nameOf(toStateId)}`}</Typography>
            {isMixed ? <Typography sx={hintSx}>{ruleText(rules[index], projectItems)}</Typography> : null}
          </Box>
        ))}
      </Box>
      {isMixed
        ? <MixedRules rules={rules} projectItems={projectItems} onReplace={setRule} />
        : <RuleFields rule={rules[0]} isPushable={isPushable} projectItems={projectItems} onChange={setRule} />}
      {!draft.listener && rules.some((rule) => rule?.condition === 'on_trigger') ? (
        <Typography sx={hintSx}>"On trigger" needs a trigger ID in "Listens to trigger".</Typography>
      ) : null}
    </Box>
  )
}

/** For an older object with different rules. They stay until the creator replaces them. */
function MixedRules({ rules, projectItems, onReplace }: { rules: Array<TransitionRule | undefined>; projectItems: ProjectItems; onReplace: (rule: TransitionRule) => void }) {
  const first = rules.find((rule) => rule !== undefined)
  // Different rules contain at least one.
  if (!first) return null
  const replacement = ruleFor(first.condition, first.requirement)
  return (
    <>
      <Typography sx={hintSx}>{`These transitions were saved with different rules. A single rule replaces them and starts with: ${ruleText(replacement, projectItems)}.`}</Typography>
      <Button onClick={() => onReplace(replacement)} sx={actionSx}>Use a single rule</Button>
    </>
  )
}

function RuleFields({ rule, isPushable, projectItems, onChange }: { rule: TransitionRule | undefined; isPushable: boolean; projectItems: ProjectItems; onChange: (rule: TransitionRule | undefined) => void }) {
  return (
    <>
      <FormControl size="small" fullWidth sx={ctrlSx}>
        <InputLabel>Condition</InputLabel>
        <Select
          label="Condition"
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
        </Select>
      </FormControl>
      {rule && rule.condition !== 'on_trigger' ? (
        <RequirementFields value={rule.requirement} projectItems={projectItems} onChange={(requirement) => onChange(ruleFor(rule.condition, requirement))} />
      ) : null}
      {/* No longer offered for a trigger. A saved item still has its effect until it is removed. */}
      {rule?.condition === 'on_trigger' && rule.requirement ? (
        <>
          <Typography sx={hintSx}>{`Required item: ${requirementText(rule.requirement, projectItems)}`}</Typography>
          <Button onClick={() => onChange(ruleFor(rule.condition, undefined))} sx={actionSx}>Remove required item</Button>
        </>
      ) : null}
    </>
  )
}

function ruleText(rule: TransitionRule | undefined, projectItems: ProjectItems): string {
  if (!rule) return 'Never'
  const condition = CONDITIONS.find(({ value }) => value === rule.condition)?.label ?? rule.condition
  return rule.requirement ? `${condition}, needs ${requirementText(rule.requirement, projectItems)}` : condition
}

function requirementText({ item, itemId, consume }: ItemRequirement, { items }: ProjectItems): string {
  const kind = itemKind({ itemType: item, itemId }, items)
  const label = GAMEPLAY_ITEM_OPTIONS.find(({ value }) => value === kind)?.label ?? kind
  const name = kind === 'equipment' ? items.find(({ id }) => id === itemId)?.name ?? `Missing: ${itemId ?? ''}`
    : kind === 'custom' ? `Quest item ${itemId ?? ''}`.trim()
      : label
  return consume ? `${name} (used up)` : name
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
