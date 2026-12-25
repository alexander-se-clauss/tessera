// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setCredentials } from '../../../auth/model/authSlice'
import { makeTileset } from '../../__tests__/harness/fixtures'
import { TEST_TOKEN, TEST_USER } from '../../__tests__/harness/mockApi'
import { createTestStore } from '../../__tests__/harness/renderEditor'
import { editorApi } from '../../api/editorApi'
import { selectActiveProjectId, setActiveProjectId } from '../../model/editorSlice'
import * as tilesets from '..'

const { endpoints } = tilesets.tilesetApi
const PROJECT = 1
const image = new File(['x'], 'sheet.png', { type: 'image/png' })
const tile = { clientId: 'a', sourceX: 0, sourceY: 0, width: 16, height: 16 }
const tilesetBody = { name: 'New', tileWidth: 16, tileHeight: 16 }
const at = { tilesetId: 10, projectId: PROJECT }
const inGroup = { ...at, groupId: 'g' }

/** Everything that is loaded before an edit. */
const PROJECTS = 'GET /api/projects'
const LIST = 'GET /api/projects/1/tilesets'
const OTHER_LIST = 'GET /api/projects/2/tilesets'
const TILESET = 'GET /api/tilesets/10'
const OTHER_TILESET = 'GET /api/tilesets/11'
const SOURCES = 'GET /api/projects/1/source-images'

type Call = { request: string; token: string | null; body: unknown }
type Store = ReturnType<typeof createTestStore>

let store: Store
let calls: Call[]
/** Answers by request. Without one, the server answers with an empty body. */
let answers: Record<string, () => Response>

const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

async function readBody(body: BodyInit | null | undefined, request: Request) {
  const form = body instanceof FormData ? body : request.headers.get('content-type')?.startsWith('multipart') ? await request.formData() : null
  if (form) return Object.fromEntries([...form.entries()].map(([key, value]) => [key, typeof value === 'string' ? JSON.parse(value) : `file ${value.name}`]))
  const text = await request.text()
  return text ? JSON.parse(text) : null
}

beforeEach(() => {
  calls = []
  answers = {
    [PROJECTS]: json([]),
    [LIST]: json([makeTileset(10, 'Ground', 2), makeTileset(11, 'Props', 2)]),
    [OTHER_LIST]: json([]),
    [TILESET]: json(makeTileset(10, 'Ground', 2)),
    [OTHER_TILESET]: json(makeTileset(11, 'Props', 2)),
    [SOURCES]: json([]),
  }
  vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
    const request = typeof input === 'string' ? new Request(new URL(input, location.href), init) : input.clone()
    const key = `${request.method} ${new URL(request.url).pathname}`
    calls.push({ request: key, token: request.headers.get('authorization'), body: await readBody(init?.body, request) })
    return (answers[key] ?? (() => new Response(null, { status: 204 })))()
  })
  store = createTestStore()
  store.dispatch(setCredentials({ token: TEST_TOKEN, user: TEST_USER }))
})

afterEach(() => {
  store.dispatch(editorApi.util.resetApiState())
  vi.unstubAllGlobals()
})

const settle = async () => {
  for (let round = 0; round < 5; round += 1) await new Promise((resolve) => setTimeout(resolve, 0))
  await Promise.all(store.dispatch(editorApi.util.getRunningQueriesThunk()))
}

/** Loads all lists and tilesets like the open editor, and forgets these requests. */
async function openEditor() {
  store.dispatch(editorApi.endpoints.listProjects.initiate())
  store.dispatch(endpoints.listTilesets.initiate(PROJECT))
  store.dispatch(endpoints.listTilesets.initiate(2))
  store.dispatch(endpoints.getTileset.initiate(10))
  store.dispatch(endpoints.getTileset.initiate(11))
  store.dispatch(endpoints.listSourceImages.initiate(PROJECT))
  await settle()
  expect(calls.map((call) => call.request).sort()).toEqual([LIST, OTHER_LIST, TILESET, OTHER_TILESET, SOURCES, PROJECTS].sort())
  expect(calls.every((call) => call.token === `Bearer ${TEST_TOKEN}`)).toBe(true)
  calls.length = 0
}

const names = () => endpoints.listTilesets.select(PROJECT)(store.getState()).data?.map((tileset) => tileset.name)

describe('edits', () => {
  it.each([
    ['createTileset', () => endpoints.createTileset.initiate({ projectId: PROJECT, body: tilesetBody }),
      'POST /api/projects/1/tilesets', tilesetBody, [LIST]],
    ['updateTileset', () => endpoints.updateTileset.initiate({ tilesetId: 10, body: tilesetBody }),
      'PUT /api/tilesets/10', tilesetBody, [LIST, TILESET]],
    ['deleteTileset', () => endpoints.deleteTileset.initiate(at),
      'DELETE /api/tilesets/10', null, [PROJECTS, LIST, TILESET]],
    ['updateTilesetGroups', () => endpoints.updateTilesetGroups.initiate({ ...at, groups: [{ id: 'g' }] }),
      'PUT /api/tilesets/10/groups', [{ id: 'g' }], [LIST, TILESET]],
    ['updateTilesetGroup', () => endpoints.updateTilesetGroup.initiate({ ...inGroup, body: { name: 'G' } }),
      'PUT /api/tilesets/10/groups/g', { name: 'G' }, [LIST, TILESET]],
    ['deleteTilesetGroup', () => endpoints.deleteTilesetGroup.initiate(inGroup),
      'DELETE /api/tilesets/10/groups/g', null, [LIST, TILESET]],
    ['storeSourceImage', () => endpoints.storeSourceImage.initiate({ projectId: PROJECT, file: image }),
      'POST /api/projects/1/source-images', { file: 'file sheet.png' }, [SOURCES]],
    ['uploadStateSprite', () => endpoints.uploadStateSprite.initiate({ ...at, sourceImage: image, tile }),
      'POST /api/tilesets/10/tiles', { sourceImage: 'file sheet.png', tiles: [tile] }, [LIST, TILESET]],
    ['uploadStateSprite without an image', () => endpoints.uploadStateSprite.initiate({ ...at, tile }),
      'POST /api/tilesets/10/tiles', { tiles: [tile] }, [LIST, TILESET]],
    ['assignTileToTilesetGroup', () => endpoints.assignTileToTilesetGroup.initiate({ ...inGroup, sourceImage: image, tile }),
      'POST /api/tilesets/10/groups/g/tiles', { sourceImage: 'file sheet.png', tile }, [LIST, TILESET]],
    ['assignTileToTilesetGroup without an image', () => endpoints.assignTileToTilesetGroup.initiate({ ...inGroup, tile }),
      'POST /api/tilesets/10/groups/g/tiles', { tile }, [LIST, TILESET]],
    ['restitchTilesetTile', () => endpoints.restitchTilesetTile.initiate({ ...at, col: 2, row: 3, sourceImage: image, tile }),
      'PUT /api/tilesets/10/tiles/2/3', { sourceImage: 'file sheet.png', tile }, [LIST, TILESET]],
    ['removeTileFromTilesetGroup', () => endpoints.removeTileFromTilesetGroup.initiate({ ...inGroup, col: 2, row: 3 }),
      'DELETE /api/tilesets/10/groups/g/tiles/2/3', null, [LIST, TILESET]],
    ['moveTileToTilesetGroup', () => endpoints.moveTileToTilesetGroup.initiate({ sourceTilesetId: 10, sourceGroupId: 'g', projectId: PROJECT, col: 2, row: 3, targetTilesetId: 11, targetGroupId: 'h' }),
      'POST /api/tilesets/10/groups/g/tiles/2/3/move', { targetTilesetId: 11, targetGroupId: 'h', duplicate: false }, [LIST, TILESET, OTHER_TILESET]],
  ] as const)('%s sends one request and reloads what it changes', async (_name, edit, request, body, reloaded) => {
    await openEditor()
    answers[request] = json(makeTileset(10, 'Changed', 2))
    await store.dispatch(edit() as ReturnType<typeof endpoints.updateTileset.initiate>)
    await settle()
    const [sent, ...others] = calls
    expect(sent).toEqual({ request, body, token: `Bearer ${TEST_TOKEN}` })
    expect(others.map((call) => call.request).sort()).toEqual([...reloaded].sort())
  })

  it('are reloaded when their project is deleted', async () => {
    await openEditor()
    await store.dispatch(editorApi.endpoints.deleteProject.initiate(PROJECT))
    await settle()
    expect(calls.slice(1).map((call) => call.request).sort()).toEqual([PROJECTS, LIST].sort())
  })
})

describe('the list of tilesets', () => {
  /** The server does not answer when the list is loaded again. */
  const blockList = () => { answers[LIST] = () => new Promise<Response>(() => {}) as unknown as Response }

  async function edit(action: unknown) {
    void store.dispatch(action as ReturnType<typeof endpoints.updateTileset.initiate>)
    for (let round = 0; round < 10; round += 1) await new Promise((resolve) => setTimeout(resolve, 0))
  }

  it('has a new tileset before it is loaded again', async () => {
    await openEditor()
    blockList()
    answers['POST /api/projects/1/tilesets'] = json(makeTileset(12, 'New', 2))
    await edit(endpoints.createTileset.initiate({ projectId: PROJECT, body: tilesetBody }))
    expect(names()).toEqual(['Ground', 'Props', 'New'])
  })

  it.each([
    ['assigned', () => endpoints.assignTileToTilesetGroup.initiate({ ...inGroup, tile }), 'POST /api/tilesets/10/groups/g/tiles', ['Changed', 'Props']],
    ['stitched again', () => endpoints.restitchTilesetTile.initiate({ ...at, col: 0, row: 0, tile }), 'PUT /api/tilesets/10/tiles/0/0', ['Changed', 'Props']],
    ['removed', () => endpoints.removeTileFromTilesetGroup.initiate({ ...inGroup, col: 0, row: 0 }), 'DELETE /api/tilesets/10/groups/g/tiles/0/0', ['Ground', 'Props']],
  ] as const)('after a tile was %s', async (_name, action, request, expected) => {
    await openEditor()
    blockList()
    answers[request] = json(makeTileset(10, 'Changed', 2))
    await edit(action())
    expect(names()).toEqual(expected)
  })
})

describe('failed uploads', () => {
  const assign = () => store.dispatch(endpoints.assignTileToTilesetGroup.initiate({ ...inGroup, tile }))
  const restitch = () => store.dispatch(endpoints.restitchTilesetTile.initiate({ ...at, col: 0, row: 0, tile }))
  const ASSIGN = 'POST /api/tilesets/10/groups/g/tiles'
  const RESTITCH = 'PUT /api/tilesets/10/tiles/0/0'

  const uploads = [['assign', assign, ASSIGN], ['restitch', restitch, RESTITCH]] as const
  const isLoggedIn = () => store.getState().auth.token !== null
  const hasProject = () => selectActiveProjectId(store.getState()) !== null

  it.each(uploads)('%s: logs out after a 401', async (_name, upload, request) => {
    store.dispatch(setActiveProjectId(PROJECT))
    answers[request] = json({ message: 'Unauthorized' }, 401)
    expect((await upload()).error).toEqual({ status: 401, data: { message: 'Unauthorized' } })
    expect([isLoggedIn(), hasProject()]).toEqual([false, false])
  })

  it.each(uploads)('%s: closes the project after a 403', async (_name, upload, request) => {
    store.dispatch(setActiveProjectId(PROJECT))
    answers[request] = json({ message: 'No access' }, 403)
    expect((await upload()).error).toEqual({ status: 403, data: { message: 'No access' } })
    expect([isLoggedIn(), hasProject()]).toEqual([true, false])
  })

  it.each(uploads)('%s: returns the message of the server after a 500', async (_name, upload, request) => {
    store.dispatch(setActiveProjectId(PROJECT))
    answers[request] = json({ message: 'Could not store the image' }, 500)
    expect((await upload()).error).toEqual({ status: 500, data: { message: 'Could not store the image' } })
    expect([isLoggedIn(), hasProject()]).toEqual([true, true])
  })

  it.each(uploads)('%s: reports a missing connection', async (_name, upload, request) => {
    store.dispatch(setActiveProjectId(PROJECT))
    answers[request] = () => { throw new TypeError('Failed to fetch') }
    expect((await upload()).error).toEqual({ status: 'FETCH_ERROR', error: 'TypeError: Failed to fetch' })
    expect([isLoggedIn(), hasProject()]).toEqual([true, true])
  })

  it('sends no token without a login', async () => {
    store = createTestStore()
    await assign()
    expect(calls[0].token).toBeNull()
  })
})

it('exports these hooks for tilesets', () => {
  expect(Object.keys(tilesets).filter((name) => /^use.*(Tileset|SourceImage|StateSprite)/.test(name)).sort()).toEqual([
    'useAssignTileToTilesetGroupMutation',
    'useCreateTilesetMutation',
    'useDeleteTilesetGroupMutation',
    'useDeleteTilesetMutation',
    'useGetTilesetQuery',
    'useLazyGetTilesetQuery',
    'useListSourceImagesQuery',
    'useListTilesetsQuery',
    'useMoveTileToTilesetGroupMutation',
    'useRemoveTileFromTilesetGroupMutation',
    'useRestitchTilesetTileMutation',
    'useStoreSourceImageMutation',
    'useUpdateTilesetGroupMutation',
    'useUpdateTilesetGroupsMutation',
    'useUpdateTilesetMutation',
    'useUploadStateSpriteMutation',
  ])
})

it('uses the cache of the editor API', () => {
  expect(tilesets.tilesetApi).toBe(editorApi)
})
