import { useRef, useState } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { useLazyGetTilesetQuery, useUpdateTilesetMutation } from '../../api/editorApi'
import { requestErrorMessage } from '../../model/requestErrorMessage'
import { tilesetKind } from './groupEdits'
import type { TilesetWorkspace } from './useTilesetWorkspace'

type TilesetKind = 'background' | 'object'
type Details = { name?: string; type?: TilesetKind }

/** Name and type of the edited tileset. */
export function useTilesetDetails({ enqueue, tileset }: Pick<TilesetWorkspace, 'enqueue' | 'tileset'>) {
  const [getTileset] = useLazyGetTilesetQuery()
  const [updateTileset] = useUpdateTilesetMutation()
  const { isAuthFailure } = useAuthErrorMessage()
  const [error, setError] = useState<string | null>(null)
  /** The name in the text field, once it was changed. */
  const [draftName, setDraftName] = useState<string | null>(null)
  /** All changes of this tileset since it was opened. */
  const details = useRef<Details>({})
  const type: TilesetKind = tileset ? tilesetKind(tileset) : 'background'

  /** Saved after the requests that are still waiting, because all of them change the same tileset. */
  const save = (changes: Details) => {
    if (!tileset) return
    Object.assign(details.current, changes)
    const changed = details.current
    void enqueue(async () => {
      const nextType = changed.type ?? type
      try {
        // The request replaces the number of rows as well, which grows with each new tile.
        const { data: latest = tileset } = await getTileset(tileset.id)
        await updateTileset({
          tilesetId: tileset.id,
          body: {
            name: changed.name ?? latest.name,
            type: nextType,
            assetType: latest.assetType,
            tileWidth: latest.tileWidth,
            tileHeight: latest.tileHeight,
            columns: latest.columns,
            rows: latest.rows,
            margin: latest.margin,
            spacing: latest.spacing,
            metadata: { ...(latest.metadata ?? {}), type: nextType },
          },
        }).unwrap()
        if (changed === details.current) setError(null)
      } catch (reason) {
        if (changed === details.current && !isAuthFailure(reason)) setError(requestErrorMessage('Could not save the tileset.', reason))
      }
    })
  }

  return {
    name: draftName ?? tileset?.name ?? '',
    type,
    /** Says that name or type could not be saved, until a later save succeeds. */
    error,
    setName: setDraftName,
    saveName: () => {
      if (!tileset || draftName === null) return
      const name = draftName.trim()
      if (!name || (name === (details.current.name ?? tileset.name) && !error)) return
      setDraftName(name)
      save({ name })
    },
    saveType: (next: TilesetKind) => save({ type: next }),
    retry: () => {
      if (error) save({})
    },
    /** Starts with another tileset. */
    reset: () => {
      details.current = {}
      setDraftName(null)
      setError(null)
    },
  }
}

export type TilesetDetails = ReturnType<typeof useTilesetDetails>
