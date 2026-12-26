import { previewPatternSx } from '../../components/assetDialogStyles'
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
    ...previewPatternSx,
    borderRadius: '16px',
    p: 4,
  }
}
