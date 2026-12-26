import { Checkbox, FormControlLabel, MenuItem, Switch } from '@mui/material'
import type { EnemySenses } from '../../model/types'
import { MovementSpeedControl } from '../actor-settings/MovementSpeedControl'
import { SettingRow, SettingSelect, WholeNumberField } from '../actor-settings/SettingFields'
import { type EnemyForm, senseLimits } from './enemyDraft'

const REACTIONS: Record<EnemySenses['reaction'], string> = { turn: 'Turn to the player', follow: 'Follow the player' }
const optionSx = { m: 0, minHeight: 36, '& .MuiFormControlLabel-label': { fontSize: 14 } }

/** How an enemy notices the player, and what it does then. */
export function SensesSettings({ form, onChange }: { form: EnemyForm; onChange: (changes: Partial<EnemyForm>) => void }) {
  const { min, max } = senseLimits
  return (
    <>
      <FormControlLabel
        label="Notices the player" labelPlacement="start"
        control={<Switch size="small" checked={form.noticesPlayer} onChange={({ target }) => onChange({ noticesPlayer: target.checked })} />}
        sx={{ ...optionSx, justifyContent: 'space-between' }}
      />
      {form.noticesPlayer && (
        <>
          <SettingRow label="Range">
            <WholeNumberField
              label="Range (tiles)" shortLabel="Tiles" value={form.range} min={min} max={max}
              onChange={(range) => onChange({ range, giveUpRange: Math.max(range, form.giveUpRange) })}
            />
          </SettingRow>
          <SettingRow label="Gives up at">
            <WholeNumberField label="Gives up at (tiles)" shortLabel="Tiles" value={form.giveUpRange} min={form.range} max={max} onChange={(giveUpRange) => onChange({ giveUpRange })} />
          </SettingRow>
          <SettingRow label="View">
            <FormControlLabel
              label="Needs a clear view"
              control={<Checkbox size="small" checked={form.needsClearView} onChange={({ target }) => onChange({ needsClearView: target.checked })} sx={{ ml: -1 }} />}
              sx={optionSx}
            />
          </SettingRow>
          <SettingRow label="Reaction">
            <SettingSelect label="Reaction" value={form.reaction} onChange={(reaction) => onChange({ reaction: reaction as EnemySenses['reaction'] })}>
              {Object.entries(REACTIONS).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
            </SettingSelect>
          </SettingRow>
          {form.reaction === 'follow' && <MovementSpeedControl name="Speed while following (tiles / s)" value={form.followSpeed} onChange={(followSpeed) => onChange({ followSpeed })} />}
        </>
      )}
    </>
  )
}
