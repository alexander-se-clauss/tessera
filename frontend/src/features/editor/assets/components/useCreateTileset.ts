import { useState } from 'react'
import { useAppDispatch, useAppSelector } from '../../../../app/hooks'
import { tilesetsForTab } from '../../components/palette/tiles'
import { useDialogAction } from '../../hooks/useDialogAction'
import { selectActiveTab, setActiveTilesetId } from '../../model/editorSlice'
import type { EditorTab } from '../../model/types'
import { useCreateTilesetMutation } from '../../tilesets'

export type NewTileset = { name: string; type: 'background' | 'object'; tileWidth: number; tileHeight: number }

type CreateTilesetOptions = {
  /** Without a project, nothing is sent. */
  projectId: number | null
  /** Whether the dialog is open. Its error belongs to one opening. */
  open: boolean
  onSelectTab: (tab: EditorTab) => void
  /** The tileset exists and is selected. */
  onCreated: () => void
}

/**
 * Creates a tileset and selects it, in a tab that offers it. Owns the request, its state and its error.
 * A request goes on when the dialog is closed.
 */
export function useCreateTileset({ projectId, open, onSelectTab, onCreated }: CreateTilesetOptions) {
  const dispatch = useAppDispatch()
  const activeTab = useAppSelector(selectActiveTab)
  const [createTileset] = useCreateTilesetMutation()
  const { error, run } = useDialogAction(open, 'Could not create the tileset.')
  const [isCreating, setIsCreating] = useState(false)

  const send = async (body: NewTileset) => {
    if (!projectId) return
    const tileset = await createTileset({ projectId, body }).unwrap()
    // A tab only offers its own type of tilesets.
    const fitsTab = tilesetsForTab([tileset], activeTab)?.length !== 0
    if (!fitsTab) onSelectTab(body.type === 'object' ? 'objects' : 'background')
    dispatch(setActiveTilesetId(tileset.id))
    onCreated()
  }

  /** `onDone` runs only if there was no error. */
  const create = (body: NewTileset, onDone: () => void) => run(async () => {
    setIsCreating(true)
    try {
      await send(body)
      onDone()
    } finally {
      setIsCreating(false)
    }
  })

  return { create, error, isCreating }
}
