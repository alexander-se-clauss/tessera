import { inspectorSx } from '../assetDialogStyles'

/** A panel of the dialog. It scrolls on its own while the panels are side by side. */
export const panelSx = { ...inspectorSx, height: { xs: 'auto', md: '100%' }, minWidth: 0, minHeight: 0, overflowY: { xs: 'visible', md: 'auto' }, scrollbarWidth: 'thin' }

/** The previews, which need no panel. */
export const previewColumnSx = { display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0, minHeight: 0, overflowY: { xs: 'visible', md: 'auto' }, '& > *': { flexShrink: 0 } }

export const hintSx = { fontSize: 13, lineHeight: 1.5, color: 'text.secondary' }
