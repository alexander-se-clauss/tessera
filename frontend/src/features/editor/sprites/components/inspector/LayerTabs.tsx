import { Box, Tab, Tabs } from '@mui/material'
import type { ReactNode } from 'react'

/** Chooses what of a frame or a step is edited. The children are the settings of the chosen layer. */
export function LayerTabs<T extends string>({ value, layers, onChange, children }: { value: T; layers: ReadonlyArray<readonly [T, string]>; onChange: (layer: T) => void; children: ReactNode }) {
  return (
    <Box>
      <Tabs
        value={value} onChange={(_, next: T) => onChange(next)} variant="fullWidth" aria-label="Edit layer"
        sx={{ minHeight: 36, mb: 1, '& .MuiTab-root': { minHeight: 36, py: 0.5, fontSize: 14, textTransform: 'none' } }}
      >
        {layers.map(([layer, label]) => <Tab key={layer} value={layer} label={label} id={`${layer}-tab`} aria-controls="layer-settings" />)}
      </Tabs>
      <Box role="tabpanel" id="layer-settings" aria-labelledby={`${value}-tab`}>{children}</Box>
    </Box>
  )
}
