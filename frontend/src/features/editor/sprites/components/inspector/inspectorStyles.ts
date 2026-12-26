import { inspectorSx } from '../../../components/assetDialogStyles'

/** The panel of the state and action inspectors. Both have the same rows in the same order, so nothing moves between them. */
export const animationInspectorSx = { ...inspectorSx, minWidth: 0, gap: 1, '& > *': { flexShrink: 0 } }

/** The name of the state or action, above the directions. */
export const inspectorHeaderSx = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, height: 36 }

/** Shows a 16 px frame at 200%, also with the frames around it on the guide of an action. */
export const PREVIEW_HEIGHT = 96
