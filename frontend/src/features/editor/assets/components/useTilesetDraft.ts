import { useEffect, useEffectEvent, useState, type Dispatch, type SetStateAction } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { requestErrorMessage } from '../../model/requestErrorMessage'
import type { ExtractedTile, Tileset } from '../../model/types'
import { TilesetPersistence } from './tilesetPersistence'
import type { GroupDraft } from './types'
import { useTilesetRequests } from './useTilesetRequests'

type TilesetDraftOptions = {
  projectId: number
  tileset: Tileset | null
  setError: Dispatch<SetStateAction<string | null>>
}

/** Groups and tiles of a tileset as they are shown. `TilesetPersistence` sends their changes. */
export function useTilesetDraft({ projectId, tileset, setError }: TilesetDraftOptions) {
  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const requests = useTilesetRequests(projectId)
  const [groups, setGroups] = useState<GroupDraft[]>([])
  const [tiles, setTiles] = useState<ExtractedTile[]>([])
  const [runningRequests, setRunningRequests] = useState(0)
  const [outdatedRevision, setOutdatedRevision] = useState(0)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [persistence] = useState(() => new TilesetPersistence({
    changeTiles: setTiles,
    changeGroups: setGroups,
    changeRunningRequests: setRunningRequests,
    showSaveError: (error) => setSaveError(error && requestErrorMessage('Could not save the tileset.', error.reason)),
    showUploadError: (error) => {
      if (!isAuthFailure(error)) setError(getMessage(error))
    },
    isAuthFailure,
  }))

  const update = useEffectEvent(() => {
    if (tileset) persistence.update({ tileset, groups, tiles }, runningRequests === 0)
  })
  useEffect(() => { update() }, [groups, outdatedRevision, runningRequests, tiles, tileset])

  const start = (next: Tileset | null) => persistence.start(next, requests)
  // Leaving the page closes the dialog as well.
  const finish = useEffectEvent(() => start(null))
  useEffect(() => () => finish(), [])

  return {
    groups,
    setGroups,
    tiles,
    setTiles,
    persistence,
    /** Starts to edit a tileset, or ends it. What is still waiting for the previous one is sent. */
    start,
    /** Says that the groups could not be saved, until a later save succeeds. */
    saveError,
    /** Changes the groups and saves them. */
    editGroups: (change: (groups: GroupDraft[]) => GroupDraft[]) => {
      persistence.markUnsaved()
      setGroups(change)
    },
    /** Uploads the image of a tile again. */
    requestUpload: (tileId: number) => {
      persistence.markOutdated(tileId)
      setOutdatedRevision((current) => current + 1)
    },
  }
}

export type TilesetDraft = ReturnType<typeof useTilesetDraft>
