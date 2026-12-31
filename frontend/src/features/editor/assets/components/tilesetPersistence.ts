import { slotKey } from '../../model/tileSlots'
import type { TilesetKind } from '../../model/tilesetKind'
import type { ExtractedTile, Tileset } from '../../model/types'
import type { TileInstruction } from '../../tilesets'
import { groupDraftsToServerGroups } from './groupEdits'
import type { GroupDraft, TileOverride } from './types'
import { nextTileId, storedTile, withSlot, withTilesetImage } from './uploadedTile'

/** What is edited of a tileset. */
export type TilesetDraftState = {
  tileset: Tileset
  groups: GroupDraft[]
  tiles: ExtractedTile[]
}

/** One tileset while it is edited. Requests that are still waiting continue with it after the dialog was closed. */
type DraftSession = TilesetDraftState & {
  requests: TilesetRequests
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

type Change<T> = (current: T) => T

export type TilesetDetailChanges = { name?: string; type?: TilesetKind }

/** The pixels for the sprite of a state: a region of a stored source image, or an image. */
export type StateSprite = { image?: Blob; region: Omit<TileInstruction, 'clientId'>; settings?: TileOverride }

export type TileMove = { sourceGroupId: string; col: number; row: number; targetTilesetId: number; targetGroupId: string }

/** Requests that change a tileset. They fail with the error of the API. */
export type TilesetRequests = {
  saveGroups: (tilesetId: number, groups: ReturnType<typeof groupDraftsToServerGroups>) => Promise<unknown>
  /** Uploads the image of a tile again. Resolves to the change of the tiles, or to null if there is nothing to upload. */
  uploadTile: (state: TilesetDraftState, tileId: number) => Promise<Change<ExtractedTile[]> | null>
  /** Adds a region of a source image to a group. The new slot is the last one of the group. */
  assignTile: (tilesetId: number, groupId: string, tile: ExtractedTile, settings: TileOverride | undefined) => Promise<Tileset>
  addStateSprite: (tilesetId: number, stateId: string, sprite: StateSprite) => Promise<{ composedImageUrl: string; addedTiles: { col: number; row: number }[] }>
  /** Resolves to the tileset that the tile has left, if it could be loaded. */
  moveTile: (tilesetId: number, move: TileMove) => Promise<Tileset | undefined>
  saveDetails: (tileset: Tileset, changes: TilesetDetailChanges) => Promise<unknown>
}

/** Shows the open tileset. */
type TilesetView = {
  changeTiles: (change: Change<ExtractedTile[]>) => void
  changeGroups: (change: Change<GroupDraft[]>) => void
  /** The number of requests that are running or waiting. */
  changeRunningRequests: (change: Change<number>) => void
  /** The groups could not be saved, or null after a later save. */
  showSaveError: (error: { reason: unknown } | null) => void
  showUploadError: (error: unknown) => void
  /** Whether the error ended the login. No message is needed then. */
  isAuthFailure: (error: unknown) => boolean
}

/**
 * Sends the changes of a tileset to the server and applies the responses.
 *
 * All requests run one after the other, because each one changes the same groups and tiles on the server.
 * The groups are saved when nothing else is running, so a save always has the latest state and the final slots.
 */
export class TilesetPersistence {
  private readonly view: TilesetView
  private session: DraftSession | null = null
  private failedSession: DraftSession | null = null
  private queue: Promise<void> = Promise.resolve()

  constructor(view: TilesetView) {
    this.view = view
  }

  /** Ends the current session and sends what is still waiting. */
  start(tileset: Tileset | null, requests: TilesetRequests): void {
    const previous = this.session
    this.session = tileset && {
      tileset, requests, groups: [], tiles: [], isUnsaved: false, unsavedAssignments: 0, hasFailed: false, isChanged: false, outdatedTileIds: [],
    }
    if (!tileset) this.setFailedSave(null)
    if (!previous) return
    for (const tileId of previous.outdatedTileIds) this.uploadOutdatedTile(previous, tileId)
    if (previous.isUnsaved || previous.unsavedAssignments || previous.hasFailed) this.save(previous)
  }

  /** Takes over what is shown now. If nothing is running, the next change is sent. */
  update(state: TilesetDraftState, isIdle: boolean): void {
    const { session } = this
    if (!session || session.tileset.id !== state.tileset.id) return
    Object.assign(session, state)
    if (!isIdle) return
    const tileId = session.outdatedTileIds.shift()
    if (tileId !== undefined) this.uploadOutdatedTile(session, tileId)
    else if (session.isUnsaved || session.unsavedAssignments) this.save(session)
  }

  /** Whether the open tileset can be loaded again without losing a change. */
  get isUntouched(): boolean {
    return this.session !== null && !this.session.isChanged
  }

  /** A group that is not shown yet, but gets tiles at once. Without it, it would be missing in the save before their upload. */
  addGroup(group: GroupDraft): void {
    if (!this.session) return
    this.session.groups = [...this.session.groups, group]
    this.markUnsaved()
  }

  /** The groups were changed. They are saved with the next update. */
  markUnsaved(): void {
    if (this.session) Object.assign(this.session, { isUnsaved: true, isChanged: true })
  }

  /** The image of a tile was changed. It is uploaded with the next update. */
  markOutdated(tileId: number): void {
    if (!this.session) return
    this.session.isChanged = true
    if (!this.session.outdatedTileIds.includes(tileId)) this.session.outdatedTileIds.push(tileId)
  }

  /** Saves the groups again whose last save failed. They can belong to a tileset that was open before. */
  retrySave(): void {
    if (this.failedSession) this.save(this.failedSession)
  }

  /**
   * Uploads tiles that were added to a group, one after the other. A group that the server does not know yet is saved before.
   * `onFailed` gets the IDs of the failed tiles before the next save, unless another tileset is open then.
   */
  assignTiles({ groupId, tiles, settingsOf, onFailed }: {
    groupId: string
    tiles: ExtractedTile[]
    settingsOf: (tileId: number) => TileOverride | undefined
    onFailed: (tileIds: number[]) => void
  }): void {
    const { session } = this
    if (!session) return
    const { requests, tileset } = session
    const isStored = tileset.groups.some((group) => String(group.id) === groupId)
    if (!isStored && (session.isUnsaved || session.hasFailed)) this.save(session)
    session.unsavedAssignments += 1

    const assign = async (tile: ExtractedTile) => {
      const updated = await requests.assignTile(tileset.id, groupId, tile, settingsOf(tile.id))
      const slot = updated.groups.find((group) => String(group.id) === groupId)?.tiles?.at(-1)
      if (!slot) throw new Error('No slot was allocated for the tile.')
      this.changeTiles(session, (current) => withTilesetImage(current, updated.imageUrl)
        .map((candidate) => (candidate.id === tile.id ? withSlot(candidate, slot, updated) : candidate)))
    }
    this.enqueue(async () => {
      const failedIds: number[] = []
      for (const tile of tiles) {
        try {
          await assign(tile)
        } catch {
          failedIds.push(tile.id)
        }
      }
      if (failedIds.length === tiles.length) session.unsavedAssignments -= 1
      if (failedIds.length && session === this.session) onFailed(failedIds)
    })
  }

  /**
   * Adds a tile for the sprite of a state. `readSprite` is called when it is sent, because earlier requests replace the
   * image of the tileset. The result is dropped if another tileset is open then, or if it is not wanted any more.
   */
  addStateSprite({ stateId, readSprite, isWanted, onAdded, onError }: {
    stateId: string
    readSprite: (state: TilesetDraftState) => StateSprite | null | Promise<StateSprite | null>
    isWanted: () => boolean
    onAdded: (tile: ExtractedTile, sprite: StateSprite) => void
    onError: (error: unknown) => void
  }): void {
    const { session } = this
    if (!session) return
    const { requests, tileset } = session
    const isCurrent = () => session === this.session && isWanted()
    this.enqueue(async () => {
      try {
        const sprite = await readSprite(session)
        if (!sprite) return
        const { composedImageUrl: imageUrl, addedTiles: [added] } = await requests.addStateSprite(tileset.id, stateId, sprite)
        this.changeTiles(session, (current) => withTilesetImage(current, imageUrl))
        if (!isCurrent()) return
        if (!added) throw new Error('No tile was allocated for the state sprite.')
        const { source, width, height } = sprite.region
        const tile = storedTile({
          id: nextTileId(session.tiles),
          slot: slotKey(added.col, added.row),
          tileset,
          imageUrl,
          source: source && { ...source, width, height },
        })
        this.changeTiles(session, (current) => [tile, ...current])
        onAdded(tile, sprite)
      } catch (error) {
        if (isCurrent()) onError(error)
      }
    })
  }

  /** Moves a tile to another tileset. If that fails, `restore` brings it back before the next save. */
  moveTile({ move, restore, onError }: { move: TileMove; restore: Change<GroupDraft[]>; onError: (error: unknown) => void }): void {
    const { session } = this
    if (!session) return
    this.enqueue(async () => {
      try {
        const updated = await session.requests.moveTile(session.tileset.id, move)
        if (updated) this.changeTiles(session, (current) => withTilesetImage(current, updated.imageUrl))
      } catch (error) {
        this.changeGroups(session, restore)
        onError(error)
      }
    })
  }

  /** Saves name and type. `changes` are read when they are sent, so that later changes are included. */
  saveDetails({ changes, onSaved, onError }: { changes: TilesetDetailChanges; onSaved: () => void; onError: (error: unknown) => void }): void {
    const { session } = this
    if (!session) return
    const { requests, tileset } = session
    this.enqueue(async () => {
      try {
        await requests.saveDetails(tileset, changes)
        onSaved()
      } catch (error) {
        onError(error)
      }
    })
  }

  /** Runs a request after all earlier ones. */
  private enqueue(request: () => Promise<void>): void {
    if (this.session) this.session.isChanged = true
    this.view.changeRunningRequests((current) => current + 1)
    this.queue = this.queue.then(request).catch(() => undefined).then(() => this.view.changeRunningRequests((current) => current - 1))
  }

  private save(session: DraftSession): void {
    session.isUnsaved = false
    session.unsavedAssignments = 0
    this.enqueue(async () => {
      try {
        await session.requests.saveGroups(session.tileset.id, groupDraftsToServerGroups(session.groups, session.tileset, session.tiles))
        session.hasFailed = false
        if (this.failedSession === session) this.setFailedSave(null)
      } catch (reason) {
        session.hasFailed = true
        // After closing the dialog there is nothing left to try again.
        if (this.session && !this.view.isAuthFailure(reason)) this.setFailedSave({ session, reason })
      }
    })
  }

  private uploadOutdatedTile(session: DraftSession, tileId: number): void {
    this.enqueue(async () => {
      try {
        const change = await session.requests.uploadTile(session, tileId)
        if (change) this.changeTiles(session, change)
      } catch (error) {
        this.view.showUploadError(error)
      }
    })
  }

  private setFailedSave(failure: { session: DraftSession; reason: unknown } | null): void {
    this.failedSession = failure?.session ?? null
    this.view.showSaveError(failure && { reason: failure.reason })
  }

  /** The session can be closed already. */
  private changeTiles(session: DraftSession, change: Change<ExtractedTile[]>): void {
    session.tiles = change(session.tiles)
    if (session === this.session) this.view.changeTiles(change)
  }

  private changeGroups(session: DraftSession, change: Change<GroupDraft[]>): void {
    session.groups = change(session.groups)
    if (session === this.session) this.view.changeGroups(change)
  }
}
