import type { SelectionMode } from '../hooks/useFrameSelection'

export function sheetStyle(panning: boolean, selectionMode: SelectionMode) {
  return {
    flex: 1,
    alignSelf: 'stretch',
    width: '100%',
    minHeight: 0,
    overflow: 'hidden',
    position: 'relative',
    // A drag can leave the sheet and must not select text there.
    userSelect: 'none',
    cursor: panning ? 'grabbing' : selectionMode === 'pan' ? 'grab' : selectionMode === 'eyedropper' ? 'copy' : 'crosshair',
    background: '#080c12',
    backgroundImage: `
      linear-gradient(45deg, rgba(255,255,255,0.018) 25%, transparent 25%),
      linear-gradient(-45deg, rgba(255,255,255,0.018) 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, rgba(255,255,255,0.018) 75%),
      linear-gradient(-45deg, transparent 75%, rgba(255,255,255,0.018) 75%)
    `,
    backgroundSize: '12px 12px, 12px 12px, 12px 12px, 12px 12px',
    backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
    borderRadius: '2px',
    border: '1px solid rgba(255,255,255,0.05)',
    p: 4,
  }
}
