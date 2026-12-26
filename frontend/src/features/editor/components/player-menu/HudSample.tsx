import { Box, ToggleButton, ToggleButtonGroup } from '@mui/material'
import { useState } from 'react'
import { editorTokens } from '../../../../app/theme'
import type { HudOptions } from '../../model/hudSettings'
import { DEMO_ITEMS } from '../../preview/engine/demoItems'
import { drawHud, type HudValues } from '../../preview/engine/hud'
import type { HudIconImages } from '../../preview/engine/hudIcons'
import { PixelCanvas } from './PixelCanvas'

const SLOTS = DEMO_ITEMS.slice(0, 2).map((item) => ({ ...item, icon: null }))
const EMPTY_SLOTS = [null, null]

const SAMPLES: ReadonlyArray<{ id: string; label: string; values: HudValues }> = [
  // Every icon can be seen.
  { id: 'half', label: 'Half health', values: { health: { currentHalfHearts: 5, maxHalfHearts: 8 }, rupees: 42, smallKeys: 2, hasBossKey: true, isDungeon: true, slots: SLOTS } },
  // Not in a dungeon, where zero small keys are only visible with the option.
  { id: 'zero', label: 'Zero', values: { health: { currentHalfHearts: 0, maxHalfHearts: 6 }, rupees: 0, smallKeys: 0, hasBossKey: false, isDungeon: false, slots: EMPTY_SLOTS } },
  { id: 'large', label: 'Large numbers', values: { health: { currentHalfHearts: 33, maxHalfHearts: 40 }, rupees: 9999, smallKeys: 100, hasBossKey: true, isDungeon: true, slots: SLOTS } },
]

/** The HUD with these settings, as the game draws it. */
export function HudSample({ icons, options }: { icons: HudIconImages; options: HudOptions }) {
  const [sampleId, setSampleId] = useState(SAMPLES[0].id)
  const { values } = SAMPLES.find(({ id }) => id === sampleId) ?? SAMPLES[0]
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, p: { xs: 1.5, sm: 3 }, flexShrink: 0, borderRadius: '16px', background: 'radial-gradient(circle at center, rgba(255,255,255,0.04), transparent 60%), rgba(4,8,12,0.45)' }}>
      <PixelCanvas
        label="Sample of the HUD"
        width={160}
        height={16}
        draw={(ctx) => drawHud(ctx, values, icons, options)}
        // Only whole multiples, so that all pixels have the same size.
        sx={{ width: { xs: 160, sm: 480, md: 640 }, height: { xs: 16, sm: 48, md: 64 } }}
      />
      <ToggleButtonGroup
        exclusive
        size="small"
        aria-label="Values of the sample"
        value={sampleId}
        onChange={(_event, id: string | null) => { if (id) setSampleId(id) }}
        sx={{
          '& .MuiToggleButton-root': {
            height: editorTokens.control.heightCompact, px: 1.5, borderColor: 'rgba(255,255,255,0.10)', color: '#8f9baa', fontSize: 12, textTransform: 'none',
            '&.Mui-selected': { color: '#4d9cff', bgcolor: 'rgba(77,156,255,0.12)' },
          },
        }}
      >
        {SAMPLES.map(({ id, label }) => <ToggleButton key={id} value={id}>{label}</ToggleButton>)}
      </ToggleButtonGroup>
    </Box>
  )
}
