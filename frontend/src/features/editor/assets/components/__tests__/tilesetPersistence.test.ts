import { describe, expect, it } from 'vitest'
import type { ExtractedTile, SourceImage, Tileset } from '../../../model/types'
import { assignTilesToGroup, createGroupDraft } from '../groupEdits'
import { TilesetPersistence, type TilesetRequests } from '../tilesetPersistence'
import type { GroupDraft } from '../types'
import { regionTile, storedTile } from '../uploadedTile'

const image: SourceImage = { id: 5, fileName: 'trees.png', imageUrl: '/trees.png', width: 64, height: 64 }

/** A sheet with one group "ground" that is stored on the server. */
function sheet(id: number, slots = ['0,0'], imageUrl = `/sheet-${id}.png`): Tileset {
  return {
    id, name: `Sheet ${id}`, imageUrl, tileWidth: 16, tileHeight: 16, columns: 4, groups: [{ id: 'ground', tiles: slots }],
    tileMap: Object.fromEntries(slots.map((slot) => [slot, {}])),
  } as unknown as Tileset
}

const flush = async () => { for (let count = 0; count < 20; count += 1) await Promise.resolve() }

/** The persistence with requests that wait for an answer. `render` does what React does after a change. */
function setup() {
  const waiting: { resolve: (value: never) => void; reject: (error: unknown) => void }[] = []
  /** The requests in the order in which they were sent. */
  const sent: string[] = []
  const request = (text: string) => {
    sent.push(text)
    return new Promise<never>((resolve, reject) => waiting.push({ resolve, reject }))
  }
  const requests: TilesetRequests = {
    saveGroups: (id, groups) => request(`save ${id}: ${groups.map((group) => `${group.name} ${group.tiles.join(' ')}`.trim()).join(', ')}`),
    uploadTile: ({ tileset }, tileId) => request(`upload ${tileset.id}: ${tileId}`),
    assignTile: (id, groupId, tile) => request(`assign ${id}: ${tile.id} to ${groupId}`),
    addStateSprite: (id, stateId) => request(`sprite ${id}: ${stateId}`),
    moveTile: (id, move) => request(`move ${id}: ${move.col},${move.row}`),
    saveDetails: (tileset, changes) => request(`details ${tileset.id}: ${changes.name}`),
  }

  let tileset: Tileset | null = null
  let groups: GroupDraft[] = []
  let tiles: ExtractedTile[] = []
  let running = 0
  let saveError: unknown = null
  const uploadErrors: unknown[] = []
  const persistence = new TilesetPersistence({
    changeTiles: (change) => { tiles = change(tiles) },
    changeGroups: (change) => { groups = change(groups) },
    changeRunningRequests: (change) => { running = change(running) },
    showSaveError: (error) => { saveError = error?.reason ?? null },
    showUploadError: (error) => { uploadErrors.push(error) },
    isAuthFailure: (error) => error === 'logged out',
  })
  const render = async () => {
    await flush()
    if (tileset) persistence.update({ tileset, groups, tiles }, running === 0)
    await flush()
  }

  return {
    persistence,
    sent,
    render,
    uploadErrors,
    saveError: () => saveError,
    tiles: () => tiles,
    groups: () => groups,
    async open(next: Tileset | null) {
      persistence.start(next, requests)
      tileset = next
      tiles = next ? [storedTile({ id: 1, slot: '0,0', tileset: next })] : []
      groups = next ? assignTilesToGroup([createGroupDraft('ground', 'Ground', 'floor', 4, 1)], 'ground', [1]) : []
      await render()
    },
    async rename(name: string) {
      persistence.markUnsaved()
      groups = groups.map((group) => ({ ...group, name }))
      await render()
    },
    async assign(...ids: number[]) {
      const failed: number[][] = []
      const added = ids.map((id) => regionTile(id, { x: 0, y: 0, width: 16, height: 16 }, image))
      tiles = [...tiles, ...added]
      groups = assignTilesToGroup(groups, 'ground', ids)
      persistence.assignTiles({ groupId: 'ground', tiles: added, settingsOf: () => undefined, onFailed: (tileIds) => failed.push(tileIds) })
      await render()
      return failed
    },
    /** Answers the oldest request that is still waiting. */
    async answer(value?: unknown) {
      waiting.shift()!.resolve(value as never)
      await render()
    },
    async fail(error: unknown = 'offline') {
      waiting.shift()!.reject(error)
      await render()
    },
  }
}

async function open() {
  const app = setup()
  await app.open(sheet(1))
  return app
}

describe('saving the groups', () => {
  it('sends nothing without a change', async () => {
    const { persistence, sent } = await open()
    expect(sent).toEqual([])
    expect(persistence.isUntouched).toBe(true)
  })

  it('saves only the latest of several changes made during a save', async () => {
    const { answer, persistence, rename, sent } = await open()
    await rename('A')
    await rename('B')
    await rename('C')
    expect(sent).toEqual(['save 1: A 0,0'])
    await answer()
    expect(sent).toEqual(['save 1: A 0,0', 'save 1: C 0,0'])
    await answer()
    expect(sent).toHaveLength(2)
    expect(persistence.isUntouched).toBe(false)
  })

  it('does not repeat a failed save by itself, but with the next change', async () => {
    const { answer, fail, rename, saveError, sent } = await open()
    await rename('A')
    await fail()
    expect(sent).toHaveLength(1)
    expect(saveError()).toBe('offline')
    await rename('B')
    await answer()
    expect(sent).toEqual(['save 1: A 0,0', 'save 1: B 0,0'])
    expect(saveError()).toBeNull()
  })

  it('repeats a failed save on request', async () => {
    const { answer, fail, persistence, rename, saveError, sent, render } = await open()
    persistence.retrySave()
    expect(sent).toEqual([])
    await rename('A')
    await fail()
    persistence.retrySave()
    await render()
    await answer()
    expect(sent).toEqual(['save 1: A 0,0', 'save 1: A 0,0'])
    expect(saveError()).toBeNull()
  })

  it('shows no message when the login has ended', async () => {
    const { fail, rename, saveError } = await open()
    await rename('A')
    await fail('logged out')
    expect(saveError()).toBeNull()
  })
})

describe('assigning tiles', () => {
  it('uploads them one after the other and saves their slots in the end', async () => {
    const { answer, assign, sent, tiles } = await open()
    const failed = await assign(2, 3)
    expect(sent).toEqual(['assign 1: 2 to ground'])
    await answer(sheet(1, ['0,0', '1,0'], '/v2.png'))
    await answer(sheet(1, ['0,0', '1,0', '2,0'], '/v3.png'))
    expect(sent.slice(1)).toEqual(['assign 1: 3 to ground', 'save 1: Ground 0,0 1,0 2,0'])
    expect(tiles().map(({ index, imageUrl }) => `${index} ${imageUrl}`)).toEqual(['0 /v3.png', '1 /v3.png', '2 /v3.png'])
    expect(failed).toEqual([])
  })

  it('reports the failed ones, and saves nothing if all of them failed', async () => {
    const { answer, assign, fail, sent } = await open()
    const first = await assign(2, 3)
    await fail()
    await answer(sheet(1, ['0,0', '1,0']))
    expect(first).toEqual([[2]])
    expect(sent.at(-1)).toBe('save 1: Ground 0,0 1,0')
    await answer()

    const second = await assign(4)
    await fail()
    expect(second).toEqual([[4]])
    expect(sent.at(-1)).toBe('assign 1: 4 to ground')
  })

  it('waits for the running save, and saves the slots after it', async () => {
    const { answer, assign, rename, sent } = await open()
    await rename('A')
    await assign(2)
    expect(sent).toEqual(['save 1: A 0,0'])
    await answer()
    await answer(sheet(1, ['0,0', '1,0']))
    expect(sent.slice(1)).toEqual(['assign 1: 2 to ground', 'save 1: A 0,0 1,0'])
  })

  it('saves a new group first', async () => {
    const { open: openSheet, ...app } = setup()
    await openSheet({ ...sheet(1), groups: [] })
    app.persistence.markUnsaved()
    await app.assign(2)
    expect(app.sent).toEqual(['save 1: Ground 0,0'])
    await app.answer()
    expect(app.sent[1]).toBe('assign 1: 2 to ground')
  })
})

describe('uploading changed tiles', () => {
  it('sends each tile once, before the groups', async () => {
    const { answer, persistence, rename, sent } = await open()
    persistence.markOutdated(1)
    persistence.markOutdated(1)
    await rename('A')
    expect(sent).toEqual(['upload 1: 1'])
    await answer((tiles: ExtractedTile[]) => tiles.map((tile) => ({ ...tile, index: 7 })))
    expect(sent).toEqual(['upload 1: 1', 'save 1: A 3,1'])
  })

  it('uploads a tile again that was changed during its upload', async () => {
    const { answer, persistence, render, sent } = await open()
    persistence.markOutdated(1)
    await render()
    persistence.markOutdated(1)
    await answer(null)
    expect(sent).toEqual(['upload 1: 1', 'upload 1: 1'])
  })

  it('reports a failed upload and saves the groups nevertheless', async () => {
    const { fail, persistence, rename, sent, uploadErrors } = await open()
    persistence.markOutdated(1)
    await rename('A')
    await fail()
    expect(uploadErrors).toEqual(['offline'])
    expect(sent).toEqual(['upload 1: 1', 'save 1: A 0,0'])
  })
})

describe('state sprites', () => {
  async function addSprite(isWanted = () => true) {
    const app = await open()
    const added: number[] = []
    const errors: unknown[] = []
    app.persistence.addStateSprite({
      stateId: 'lit',
      readSprite: () => ({ region: { sourceX: 0, sourceY: 0, width: 16, height: 16 } }),
      isWanted,
      onAdded: (tile) => added.push(tile.index),
      onError: (error) => errors.push(error),
    })
    await app.render()
    return { ...app, added, errors }
  }
  const response = { composedImageUrl: '/v2.png', addedTiles: [{ col: 1, row: 1 }] }

  it('adds a tile for the new slot', async () => {
    const { added, answer, tiles } = await addSprite()
    await answer(response)
    expect(added).toEqual([5])
    expect(tiles().map(({ id, index, imageUrl }) => [id, index, imageUrl])).toEqual([[2, 5, '/v2.png'], [1, 0, '/v2.png']])
  })

  it('only takes over the new image if the sprite is not wanted any more', async () => {
    const { added, answer, errors, tiles } = await addSprite(() => false)
    await answer(response)
    expect([added, errors]).toEqual([[], []])
    expect(tiles().map(({ id, imageUrl }) => [id, imageUrl])).toEqual([[1, '/v2.png']])
  })

  it('reports a response without a slot', async () => {
    const { answer, errors } = await addSprite()
    await answer({ ...response, addedTiles: [] })
    expect(errors).toEqual([new Error('No tile was allocated for the state sprite.')])
  })
})

it('brings a tile back before the next save when it could not be moved', async () => {
  const { fail, groups, persistence, rename, sent } = await open()
  const [before] = groups()
  const errors: unknown[] = []
  persistence.moveTile({
    move: { sourceGroupId: 'ground', col: 0, row: 0, targetTilesetId: 2, targetGroupId: 'rocks' },
    restore: (current) => current.map((group) => ({ ...group, name: `${before.name} restored` })),
    onError: (error) => errors.push(error),
  })
  await rename('Ground')
  await fail()
  expect(sent).toEqual(['move 1: 0,0', 'save 1: Ground restored 0,0'])
  expect(errors).toEqual(['offline'])
})

it('sends the latest name when its turn comes', async () => {
  const { answer, persistence, rename, sent } = await open()
  await rename('A')
  const changes = { name: 'Mead' }
  persistence.saveDetails({ changes, onSaved: () => {}, onError: () => {} })
  changes.name = 'Meadow'
  await answer()
  expect(sent).toEqual(['save 1: A 0,0', 'details 1: Meadow'])
})

describe('leaving the tileset', () => {
  it('finishes uploads and then saves the final slots after closing', async () => {
    const { answer, assign, open: openSheet, persistence, sent } = await open()
    await assign(2)
    persistence.markOutdated(1)
    await openSheet(null)
    expect(sent).toEqual(['assign 1: 2 to ground'])
    await answer(sheet(1, ['0,0', '1,0']))
    await answer(null)
    expect(sent.slice(1)).toEqual(['upload 1: 1', 'save 1: Ground 0,0 1,0'])
  })

  it('does not report failures after closing, and forgets the failed save', async () => {
    const { assign, fail, open: openSheet, persistence, render, saveError, sent } = await open()
    const failed = await assign(2)
    await openSheet(null)
    await fail()
    await fail()
    persistence.retrySave()
    await render()
    expect(failed).toEqual([])
    expect(saveError()).toBeNull()
    expect(sent).toEqual(['assign 1: 2 to ground', 'save 1: Ground 0,0'])
  })

  it('saves the previous tileset before the next one, whose tiles stay as they are', async () => {
    const { answer, assign, open: openSheet, rename, sent, tiles } = await open()
    await assign(2)
    await openSheet(sheet(2))
    await rename('Rocks')
    await answer(sheet(1, ['0,0', '1,0'], '/v2.png'))
    await answer()
    expect(sent).toEqual(['assign 1: 2 to ground', 'save 1: Ground 0,0 1,0', 'save 2: Rocks 0,0'])
    expect(tiles().map((tile) => tile.imageUrl)).toEqual(['/sheet-2.png'])
  })

  it('tries a failed save again, also on request while another tileset is open', async () => {
    const { answer, fail, open: openSheet, persistence, rename, render, saveError, sent } = await open()
    await rename('A')
    await fail()
    await openSheet(sheet(2))
    await fail()
    expect(saveError()).toBe('offline')
    persistence.retrySave()
    await render()
    await answer()
    expect(sent).toEqual(['save 1: A 0,0', 'save 1: A 0,0', 'save 1: A 0,0'])
    expect(saveError()).toBeNull()
  })
})
