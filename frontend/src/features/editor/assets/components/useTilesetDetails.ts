import { useRef, useState } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { requestErrorMessage } from '../../model/requestErrorMessage'
import { tilesetKind, type TilesetKind } from '../../model/tilesetKind'
import type { TilesetDetailChanges } from './tilesetPersistence'
import type { TilesetWorkspace } from './useTilesetWorkspace'

/** Name and type of the edited tileset. */
export function useTilesetDetails({ persistence, tileset }: Pick<TilesetWorkspace, 'persistence' | 'tileset'>) {
  const { isAuthFailure } = useAuthErrorMessage()
  const [error, setError] = useState<string | null>(null)
  /** The name in the text field, once it was changed. */
  const [draftName, setDraftName] = useState<string | null>(null)
  /** All changes of this tileset since it was opened. */
  const details = useRef<TilesetDetailChanges>({})
  const type: TilesetKind = tileset ? tilesetKind(tileset) : 'background'

  const save = (changes: TilesetDetailChanges) => {
    Object.assign(details.current, changes)
    const changed = details.current
    persistence.saveDetails({
      changes: changed,
      onSaved: () => { if (changed === details.current) setError(null) },
      onError: (reason) => {
        if (changed === details.current && !isAuthFailure(reason)) setError(requestErrorMessage('Could not save the tileset.', reason))
      },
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
