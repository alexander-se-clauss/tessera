import { useEffect, useState } from 'react'
import { tileOverridesOf } from './tileOverrideEdits'
import type { PickTarget, TileActions } from './useTileActions'
import type { TilesetWorkspace } from './useTilesetWorkspace'

type TilePickerOptions = {
  workspace: TilesetWorkspace
  actions: TileActions
  sourceImageUrl?: string
}

/**
 * Picks an animation frame or a state sprite for the selected tile, with a click on the source image or on a tile of the layout.
 * Another group can be shown meanwhile. Afterwards the tile is selected again for which the picker was started.
 */
export function useTilePicker({ workspace, actions, sourceImageUrl }: TilePickerOptions) {
  const { activeGroup, groups, selectedTileId } = workspace
  const [picker, setPicker] = useState<PickTarget & { sourceImageUrl?: string } | null>(null)
  const targetGroup = groups.find((group) => group.id === picker?.groupId)
  const isPlaced = targetGroup?.tileRefs.some((ref) => ref.tileId === picker?.tileId)
  const settings = targetGroup && picker ? tileOverridesOf(targetGroup)[String(picker.tileId)] : undefined
  const stateDefs = settings?.isStateful ? settings.stateDefs ?? [] : []
  const stateIndex = stateDefs.findIndex((state) => state.id === picker?.stateId && !state.absent)

  const isCurrent = picker != null && isPlaced &&
    // Choosing the first image can be part of picking.
    (!picker.sourceImageUrl || picker.sourceImageUrl === sourceImageUrl) &&
    (picker.stateId === undefined || stateIndex >= 0)
  // Not only hidden, or the picker would come back later.
  if (picker && !isCurrent) setPicker(null)
  const current = isCurrent ? picker : null

  const editedGroup = current && targetGroup ? targetGroup : activeGroup
  const editedTileId = current?.tileId ?? selectedTileId

  const finish = () => {
    if (!current) return
    setPicker(null)
    if (activeGroup?.id !== current.groupId) workspace.selectGroup(current.groupId)
    workspace.setSelectedTileId(current.tileId)
  }

  useEffect(() => {
    if (!current) return
    // In the capture phase, because the dialog closes on Escape.
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      finish()
    }
    window.addEventListener('keydown', cancelOnEscape, true)
    return () => window.removeEventListener('keydown', cancelOnEscape, true)
  })

  /** Starts picking, or cancels it if it is already active for the same target. */
  const toggle = (stateId?: string) => {
    if (current && current.stateId === stateId) finish()
    else if (editedGroup && editedTileId != null) setPicker({ groupId: editedGroup.id, tileId: editedTileId, sourceImageUrl, stateId })
  }

  return {
    target: current as PickTarget | null,
    kind: current ? (current.stateId === undefined ? 'frame' as const : 'state' as const) : null,
    stateIndex: current?.stateId === undefined ? null : stateIndex,
    /** The tile of the inspector. It stays the same while another group is shown to pick from. */
    editedGroup,
    editedTileId,
    toggleFrame: () => toggle(),
    toggleState: (index: number) => {
      const edited = editedGroup ? tileOverridesOf(editedGroup)[String(editedTileId)] : undefined
      toggle(edited?.stateDefs?.[index]?.id)
    },
    pickLayoutTile: (tileId: number) => {
      if (!current) return
      if (current.stateId === undefined) actions.addFrameFromTile(current, tileId)
      else actions.setStateSpriteFromTile(current, tileId)
      finish()
    },
    finish,
  }
}

export type TilePicker = ReturnType<typeof useTilePicker>
