import ExtensionIcon from '@mui/icons-material/Extension'
import { Box, Typography } from '@mui/material'
import { editorTokens as tok } from '../theme'

/** Icon and name of the product, the same on every page. */
export function ProductLogo() {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
      <ExtensionIcon sx={{ fontSize: 18, color: tok.accent.main }} />
      <Typography sx={{ fontWeight: 650, fontSize: 18, color: tok.text.primary }}>Tessera</Typography>
    </Box>
  )
}
