import { useCallback, useEffect, useEffectEvent, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { useUpdateTilesetGroupsMutation } from '../../api/editorApi'
import { requestErrorMessage } from '../../model/requestErrorMessage'
import type { ExtractedTile, Tileset } from '../../model/types'
import { groupDraftsToServerGroups } from './groupEdits'
import type { GroupDraft } from './types'
import { useTileUpload } from './useTileUpload'

/** One tileset while it is edited. Requests that are still waiting continue with it after the dialog was closed. */
export type DraftSession = {
  tileset: Tileset
  groups: GroupDraft[]
  tiles: ExtractedTile[]
  isUnsaved: boolean
  /** Number of assignments since the last save. The server knows their slots, but not their positions. */
  unsavedAssignments: number
  /** The last save failed. Another one is tried with the next change, or at the end. */
  hasFailed: boolean
  /** Whether anything was changed here, so that the tileset must not be loaded again. */
  isChanged: boolean
  /** Tiles whose image has to be uploaded again. */
  outdatedTileIds: number[]
}

type TilesetDraftOptions = {
  projectId: number
  tileset: Tileset | null
  setError: Dispatch<SetStateAction<string | null>>
}

/**
 * Groups and tiles of a tileset, and the requests that change them.
 *
 * All requests run one after the other, because each one changes the same groups and tiles on the server.
 * The groups are saved when nothing else is running, so a save always has the latest state and the final slots.
 */
export function useTilesetDraft({ projectId, tileset, setError }: TilesetDraftOptions) {
  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const [updateTilesetGroups] = useUpdateTilesetGroupsMutation()
  const uploadTile = useTileUpload(projectId)
  const [groups, setGroups] = useState<GroupDraft[]>([])
  const [tiles, setTiles] = useState<ExtractedTile[]>([])
  const [runningRequests, setRunningRequests] = useState(0)
  const [outdatedRevision, setOutdatedRevision] = useState(0)
  const session = useRef<DraftSession | null>(null)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const [saveError, setSaveError] = useState<string | null>(null)
  const failedSession = useRef<DraftSession | null>(null)

  const setFailedSave = (target: DraftSession | null, message: string | null) => {
    failedSession.current = target
    setSaveError(message)
  }

  /** Runs a request after all earlier ones. */
  const enqueue = useCallback((request: () => Promise<void>): Promise<void> => {
    if (session.current) session.current.isChanged = true
    setRunningRequests((current) => current + 1)
    const result = queue.current.then(request)
    queue.current = result.catch(() => undefined).then(() => setRunningRequests((current) => current - 1))
    return result
  }, [])

  const report = (error: unknown) => {
    if (!isAuthFailure(error)) setError(getMessage(error))
  }

  /** Changes the tiles of a session, which can be closed already. */
  const updateTiles = (target: DraftSession, change: (tiles: ExtractedTile[]) => ExtractedTile[]) => {
    target.tiles = change(target.tiles)
    if (target === session.current) setTiles(change)
  }

  const updateGroups = (target: DraftSession, change: (groups: GroupDraft[]) => GroupDraft[]) => {
    target.groups = change(target.groups)
    if (target === session.current) setGroups(change)
  }

  const save = (target: DraftSession) => {
    target.isUnsaved = false
    target.unsavedAssignments = 0
    return enqueue(async () => {
      try {
        await updateTilesetGroups({
          projectId,
          tilesetId: target.tileset.id,
          groups: groupDraftsToServerGroups(target.groups, target.tileset, target.tiles),
        }).unwrap()
        target.hasFailed = false
        if (failedSession.current === target) setFailedSave(null, null)
      } catch (error) {
        target.hasFailed = true
        // After closing the dialog there is nothing left to try again.
        if (session.current && !isAuthFailure(error)) setFailedSave(target, requestErrorMessage('Could not save the tileset.', error))
      }
    })
  }

  const uploadOutdatedTile = (target: DraftSession, tileId: number) => enqueue(async () => {
    try {
      const change = await uploadTile(target, tileId)
      if (change) updateTiles(target, change)
    } catch (error) {
      report(error)
    }
  })

  const sendNext = useEffectEvent(() => {
    const current = session.current
    if (!current || current.tileset.id !== tileset?.id) return
    Object.assign(current, { tileset, groups, tiles })
    if (runningRequests > 0) return
    const tileId = current.outdatedTileIds.shift()
    if (tileId !== undefined) void uploadOutdatedTile(current, tileId)
    else if (current.isUnsaved || current.unsavedAssignments) void save(current)
  })
  useEffect(() => { sendNext() }, [groups, outdatedRevision, runningRequests, tiles, tileset])

  /** Ends the current session and sends what is still waiting. */
  const start = (next: Tileset | null) => {
    const previous = session.current
    session.current = next && {
      tileset: next, groups: [], tiles: [], isUnsaved: false, unsavedAssignments: 0, hasFailed: false, isChanged: false, outdatedTileIds: [],
    }
    if (!next) setFailedSave(null, null)
    if (!previous) return
    for (const tileId of previous.outdatedTileIds) void uploadOutdatedTile(previous, tileId)
    if (previous.isUnsaved || previous.unsavedAssignments || previous.hasFailed) void save(previous)
  }

  // Leaving the page closes the dialog as well.
  const finish = useEffectEvent(() => start(null))
  useEffect(() => () => finish(), [])

  return {
    groups,
    setGroups,
    tiles,
    setTiles,
    session,
    start,
    enqueue,
    updateTiles,
    updateGroups,
    /** Saves the positions of assigned tiles after their upload. */
    addUnsavedAssignment: (target: DraftSession) => { target.unsavedAssignments += 1 },
    cancelUnsavedAssignment: (target: DraftSession) => { target.unsavedAssignments -= 1 },
    /** Says that the groups could not be saved, until a later save succeeds. */
    saveError,
    retrySave: () => {
      if (failedSession.current) void save(failedSession.current)
    },
    /** Saves a group that the server does not know yet, before a request for it is sent. */
    saveNewGroup: (target: DraftSession, groupId: string) => {
      const isStored = target.tileset.groups.some((group) => String(group.id) === groupId)
      if (!isStored && (target.isUnsaved || target.hasFailed)) void save(target)
    },
    /** Changes the groups and saves them. */
    editGroups: (change: (groups: GroupDraft[]) => GroupDraft[]) => {
      if (session.current) Object.assign(session.current, { isUnsaved: true, isChanged: true })
      setGroups(change)
    },
    /** Uploads the image of a tile again. */
    requestUpload: (tileId: number) => {
      if (session.current) session.current.isChanged = true
      const outdated = session.current?.outdatedTileIds
      if (outdated && !outdated.includes(tileId)) outdated.push(tileId)
      setOutdatedRevision((current) => current + 1)
    },
  }
}

export type TilesetDraft = ReturnType<typeof useTilesetDraft>
