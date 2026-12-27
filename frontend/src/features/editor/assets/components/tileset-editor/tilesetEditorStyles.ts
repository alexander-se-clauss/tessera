import { editorTokens } from '../../../../../app/theme'

export { previewPatternSx } from '../../../components/assetDialogStyles'

export { sectionLabelSx } from '../../../components/assetDialogStyles'

/** Explains the next step where something is still empty. */
export const hintSx = {
  fontSize: 13,
  lineHeight: 1.5,
  color: 'rgba(220,230,245,0.72)',
} as const

/** A button next to the title of the dialog, as high as the select beside it. */
export const headerButtonSx = {
  height: editorTokens.input.height,
  px: 1.5,
  flexShrink: 0,
  borderRadius: '10px',
  fontSize: 13,
  fontWeight: 500,
  letterSpacing: 0,
  textTransform: 'none',
  color: 'rgba(240,245,255,0.92)',
  bgcolor: 'rgba(255,255,255,0.035)',
  '&:hover': { bgcolor: 'rgba(255,255,255,0.055)' },
} as const

export function pixelModeButtonSx(active: boolean) {
  return {
    width: 32,
    height: 32,
    borderRadius: '4px',
    color: active ? '#d8ecff' : '#8b949e',
    background: active ? 'rgba(93,158,255,0.16)' : 'transparent',
    border: active ? '1px solid rgba(93,158,255,0.45)' : '1px solid rgba(255,255,255,0.07)',
    '&:hover': {
      background: active ? 'rgba(93,158,255,0.22)' : 'rgba(255,255,255,0.04)',
      borderColor: active ? 'rgba(93,158,255,0.55)' : 'rgba(255,255,255,0.1)',
    },
  } as const
}
