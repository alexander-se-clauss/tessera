import { Box, Typography } from '@mui/material'
import { editorTokens } from '../../../app/theme'
import { DROP_KINDS, DROP_NAMES, type DropChances, nothingChance } from '../model/drops'
import { SettingRow, WholeNumberField } from './actor-settings/SettingFields'
import { HudIcon } from './HudIcon'

/** The chances of what a destroyed object or a defeated enemy leaves. A field takes at most what the others leave of 100%. */
export function DropFields({ value, onChange }: { value: DropChances; onChange: (value: DropChances) => void }) {
  const nothing = nothingChance(value)
  return (
    <Box role="group" aria-label="Drop chances" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {DROP_KINDS.map((kind) => (
        <SettingRow key={kind} label={DROP_NAMES[kind]}>
          <WholeNumberField
            label={`${DROP_NAMES[kind]} (%)`} icon={<HudIcon name={kind === 'heart' ? 'fullHeart' : 'rupee'} size={16} />} unit="%"
            value={value[kind]} min={0} max={value[kind] + nothing} onChange={(chance) => onChange({ ...value, [kind]: chance })}
          />
        </SettingRow>
      ))}
      <SettingRow label="Nothing">
        <Typography aria-label="Nothing" component="output" sx={{ fontSize: 13, lineHeight: `${editorTokens.input.height}px`, color: 'text.secondary' }}>{nothing}%</Typography>
      </SettingRow>
    </Box>
  )
}
