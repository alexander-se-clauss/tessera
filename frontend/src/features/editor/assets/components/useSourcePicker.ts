import { useEffect, useState } from 'react'
import { tileOverridesOf } from './tileOverrideEdits'
import type { GroupDraft } from './types'

/** What the next click on the source image is used for. */
type SourcePicker = { groupId: string; tileId: number; sourceImageUrl?: string; stateId?: string }

type SourcePickerOptions = {
  activeGroup: GroupDraft | null
  selectedTileId: number | null
  sourceImageUrl?: string
}

/** Picks an animation frame or a state sprite for the selected tile. Ends as soon as something else is selected. */
export function useSourcePicker({ activeGroup, selectedTileId, sourceImageUrl }: SourcePickerOptions) {
  const [picker, setPicker] = useState<SourcePicker | null>(null)
  const settings = activeGroup && selectedTileId != null ? tileOverridesOf(activeGroup)[String(selectedTileId)] : undefined
  const stateDefs = settings?.isStateful ? settings.stateDefs ?? [] : []
  const stateIndex = stateDefs.findIndex((state) => state.id === picker?.stateId && !state.absent)

  const isCurrent = picker != null &&
    picker.groupId === activeGroup?.id &&
    picker.tileId === selectedTileId &&
    picker.sourceImageUrl === sourceImageUrl &&
    (picker.stateId === undefined || stateIndex >= 0)
  // Not only hidden, or the picker would come back when the tile is selected again.
  if (picker && !isCurrent) setPicker(null)
  const current = isCurrent ? picker : null

  useEffect(() => {
    if (!current) return
    // In the capture phase, because the dialog closes on Escape.
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setPicker(null)
    }
    window.addEventListener('keydown', cancelOnEscape, true)
    return () => window.removeEventListener('keydown', cancelOnEscape, true)
  }, [current])

  /** Starts picking, or cancels it if it is already active for the same target. */
  const toggle = (stateId?: string) => {
    if (!activeGroup || selectedTileId == null) return
    setPicker(current && current.stateId === stateId ? null : { groupId: activeGroup.id, tileId: selectedTileId, sourceImageUrl, stateId })
  }

  return {
    picker: current,
    kind: current ? (current.stateId === undefined ? 'frame' as const : 'state' as const) : null,
    stateIndex: current?.stateId === undefined ? null : stateIndex,
    toggleFrame: () => toggle(),
    toggleState: (index: number) => toggle(stateDefs[index]?.id),
    cancel: () => setPicker(null),
  }
}
