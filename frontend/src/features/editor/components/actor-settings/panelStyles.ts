import { inspectorFieldSx, inspectorSx } from '../assetDialogStyles'

/** A panel of the dialog. It scrolls on its own while the panels are side by side. */
export const panelSx = { ...inspectorSx, height: { xs: 'auto', md: '100%' }, minWidth: 0, minHeight: 0, overflowY: { xs: 'visible', md: 'auto' }, scrollbarWidth: 'thin' }

/** The previews, which need no panel. */
export const previewColumnSx = { display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0, minHeight: 0, overflowY: { xs: 'visible', md: 'auto' }, '& > *': { flexShrink: 0 } }

export const hintSx = { fontSize: 13, lineHeight: 1.5, color: 'text.secondary' }

/** A field of 36 px without a frame. */
export const settingFieldSx = {
  ...inspectorFieldSx,
  width: '100%',
  '& .MuiFormHelperText-root': { fontSize: 12, lineHeight: 1.35, mt: 0.5 },
  '& .MuiSelect-select': { pl: '0 !important' },
  '& input[type=number]': { MozAppearance: 'textfield' },
  '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': { WebkitAppearance: 'none', margin: 0 },
}
