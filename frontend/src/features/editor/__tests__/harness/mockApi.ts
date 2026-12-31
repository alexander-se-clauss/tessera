import type { AudioKind } from '../../model/audioClips'
import { emptyEquipment, type Equipment } from '../../model/equipment'
import type { HudSettings } from '../../model/hudSettings'
import type { ProjectSounds } from '../../model/soundCues'
import { emptyStory, type Story } from '../../model/story'
import type { AssignMapToGroupRequest, EnemyType, EnemyTypeRequest, EntryPoint, EventRequest, GameMap, MapCreateRequest, MapGroup, MapGroupRequest, MapUpdateRequest, ObjectTypeRequest, PlayerConfig, Project, ProjectRequest, TileGroup, Tileset } from '../../model/types'
import type { TilesetRequest } from '../../tilesets'
import type { PixelSettings } from '../../model/tilePixels'
import { makeAudioClip, makeComposedTileset, makeSourceImage, makeMap, makeTileset, type EditorData } from './fixtures'

export const TEST_TOKEN = 'test-token'
export const TEST_USER = { id: 1, username: 'tester', role: 'USER', createdAt: '2026-01-01T00:00:00.000Z' }

export type ApiCall = { method: string; path: string; body: unknown }
type ApiRule = { delay?: number; status?: number; body?: unknown }
type ApiResult = { status: number; body?: unknown }
type Slot = { col: number; row: number }
type TileSettings = PixelSettings & { width: number; height: number; source?: { imageId: number; x: number; y: number } }
type TileRegion = { clientId: string; animated?: boolean; frameDuration?: number; frames?: TileSettings[] | null } & TileSettings

/** Multipart requests are recorded as an object: files by their name, `kind` as text and everything else as parsed JSON. */
function readForm(form: FormData) {
  return Object.fromEntries([...form.entries()].map(([key, value]) => [key, typeof value !== 'string' ? value.name : key === 'kind' ? value : JSON.parse(value)]))
}

/** Without a loadout in the request, the stored one is kept. */
const withStoredLoadout = (config: PlayerConfig, project: Project): PlayerConfig => {
  const loadout = config.loadout ?? project.playerConfig?.loadout
  return loadout ? { ...config, loadout } : config
}

/**
 * In-memory replacement for the backend.
 *
 * A request changes the data when it arrives. Its response follows after the configured delay.
 * Timestamps behave like the backend: an update without a change keeps `updatedAt`, and the response to
 * an update still has the previous `updatedAt`, because the backend sets the new one after mapping it.
 */
export function createMockApi(data: EditorData) {
  const calls: ApiCall[] = []
  const unhandled: string[] = []
  const rules = new Map<string, ApiRule>()
  let nextId = 1000
  let revision = 0

  const nextTimestamp = () => new Date(Date.UTC(2026, 1, 1) + (revision += 1) * 1000).toISOString()

  function update<T extends { updatedAt: string }>(item: T, changes: Partial<T>): T {
    const before = JSON.stringify(item)
    const previousUpdatedAt = item.updatedAt
    Object.assign(item, changes)
    if (JSON.stringify(item) !== before) item.updatedAt = nextTimestamp()
    return { ...item, updatedAt: previousUpdatedAt }
  }

  function remove<T extends { id: number }>(items: T[], id: number): ApiResult {
    const index = items.findIndex((item) => item.id === id)
    if (index < 0) return { status: 404 }
    items.splice(index, 1)
    return { status: 204 }
  }

  function created<T extends object>(items: T[], item: T): ApiResult {
    items.push(item)
    return { status: 201, body: item }
  }

  function found<T>(item: T | undefined, respond: (item: T) => unknown = (value) => value): ApiResult {
    return item ? { status: 200, body: respond(item) } : { status: 404 }
  }

  // ── Composed tilesets, like `TilesetService` ─────────────────────────────

  const slotKey = ({ col, row }: Slot) => `${col},${row}`

  /** The first free slots of the sheet, row by row. */
  function reserveSlots(tileMap: NonNullable<Tileset['tileMap']>, columns: number, count: number) {
    const slots: Slot[] = []
    for (let index = 0; slots.length < count; index += 1) {
      const slot = { col: index % columns, row: Math.floor(index / columns) }
      if (!(slotKey(slot) in tileMap)) slots.push(slot)
    }
    return slots
  }

  /** Every change of the pixels creates a new image file. */
  const nextImage = (tileset: Tileset) => ({ imageUrl: `/assets/${tileset.id}-v${revision + 1}.png` })

  const changeSlots = (tileset: Tileset, groupId: string, change: (slots: string[]) => string[]) => tileset.groups.map((group) => (
    String(group.id) === groupId ? { ...group, tiles: change(group.tiles ?? []) } : group
  ))

  function writePixels(tileMap: NonNullable<Tileset['tileMap']>, slot: string, settings: PixelSettings) {
    const next = { ...tileMap[slot] }
    for (const key of ['blockedColors', 'deletedPixels'] as const) {
      if (settings[key]?.length) next[key] = settings[key]
      else if (settings[key]) delete next[key]
    }
    tileMap[slot] = next
  }

  function putTile(tileMap: NonNullable<Tileset['tileMap']>, slots: Slot[], tile: TileRegion) {
    const { frameDuration } = tile
    slots.forEach((slot, index) => {
      tileMap[slotKey(slot)] = slots.length > 1 && index === 0
        ? { animated: true, frameCount: slots.length, frameDuration: frameDuration ?? 120, frameSlots: slots }
        : { animated: false }
      const region = slots.length > 1 ? tile.frames![index] : tile
      writePixels(tileMap, slotKey(slot), region)
      if (region.source) tileMap[slotKey(slot)].source = { ...region.source, width: region.width, height: region.height }
    })
  }

  /** The pixel settings of a tile in its group are also stored with its slot. */
  function tileMapWithSettings(tileset: Tileset, groups: TileGroup[]) {
    const tileMap = { ...tileset.tileMap }
    for (const group of groups) {
      const overrides = (group.metadata?.tileOverrides ?? {}) as Record<string, PixelSettings>
      group.tileRefs?.forEach(({ tileId }, index) => {
        const slot = group.tiles?.[index]
        if (slot && overrides[tileId] && tileMap[slot]) writePixels(tileMap, slot, overrides[tileId])
      })
    }
    return tileMap
  }

  const frameCount = (tile: TileRegion) => (tile.animated && tile.frames?.length ? tile.frames.length : 1)

  function handleComposedTileset(method: string, tileset: Tileset, path: string[], body: unknown): ApiResult | null {
    const respond = (changes: Partial<Tileset>) => ({ status: 200, body: update(tileset, changes) })
    const tileMap = { ...tileset.tileMap }
    const [child, first, second, col, row, action] = path

    if (child === 'tiles' && !first && method === 'POST') {
      const addedTiles = (body as { tiles: TileRegion[] }).tiles.map((tile) => {
        const slots = reserveSlots(tileMap, tileset.columns, frameCount(tile))
        putTile(tileMap, slots, tile)
        return { clientId: tile.clientId, ...slots[0], frameSlots: slots }
      })
      update(tileset, { tileMap, ...nextImage(tileset) })
      return { status: 200, body: { tilesetId: tileset.id, composedImageUrl: tileset.imageUrl, addedTiles } }
    }

    if (child === 'groups' && !first) {
      if (method === 'PUT') return respond({ groups: body as TileGroup[], tileMap: tileMapWithSettings(tileset, body as TileGroup[]) })
    }
    if (method === 'POST' && child === 'groups' && second === 'tiles' && !col) {
      if (!tileset.groups.some((group) => String(group.id) === first)) return { status: 404 }
      const { tile } = body as { tile: TileRegion }
      const slots = reserveSlots(tileMap, tileset.columns, frameCount(tile))
      putTile(tileMap, slots, tile)
      return respond({ tileMap, groups: changeSlots(tileset, first, (tiles) => [...tiles, slotKey(slots[0])]), ...nextImage(tileset) })
    }
    if (method === 'PUT' && child === 'tiles' && second) {
      const { tile } = body as { tile: TileRegion }
      const base = { col: Number(first), row: Number(second) }
      const previous = tileMap[slotKey(base)]
      for (const slot of previous?.animated ? previous.frameSlots : []) delete tileMap[slotKey(slot)]
      tileMap[slotKey(base)] = {}
      putTile(tileMap, [base, ...reserveSlots(tileMap, tileset.columns, frameCount(tile) - 1)], tile)
      return respond({ tileMap, ...nextImage(tileset) })
    }
    if (method === 'POST' && child === 'groups' && second === 'tiles' && action === 'move') {
      const { targetTilesetId, targetGroupId } = body as { targetTilesetId: number; targetGroupId: string }
      const target = data.tilesets.find((candidate) => candidate.id === targetTilesetId)
      const source = `${col},${row}`
      if (!target || !(source in tileMap)) return { status: 404 }
      const targetMap = { ...target.tileMap }
      const [slot] = reserveSlots(targetMap, target.columns, 1)
      targetMap[slotKey(slot)] = tileMap[source]
      delete tileMap[source]
      update(tileset, { tileMap, groups: changeSlots(tileset, first, (tiles) => tiles.filter((tile) => tile !== source)), ...nextImage(tileset) })
      return { status: 200, body: update(target, { tileMap: targetMap, groups: changeSlots(target, targetGroupId, (tiles) => [...tiles, slotKey(slot)]), ...nextImage(target) }) }
    }
    return null
  }

  function handle(method: string, path: string, body: unknown): ApiResult {
    const [, resource, idText, child, ...rest] = path.replace(/^\/api/, '').split('/')
    const id = Number(idText)

    if (resource === 'tilesets' && child) {
      const tileset = data.tilesets.find((candidate) => candidate.id === id)
      if (!tileset) return { status: 404 }
      const result = handleComposedTileset(method, tileset, [child, ...rest], body)
      if (result) return result
    }

    switch (`${method} ${resource}${idText ? '/:id' : ''}${child ? `/${child}` : ''}`) {
      case 'GET auth/:id': return { status: 200, body: TEST_USER }
      case 'GET projects': return { status: 200, body: data.projects }
      case 'POST projects': {
        const request = body as ProjectRequest
        const now = nextTimestamp()
        return created(data.projects, {
          id: nextId++,
          ownerId: TEST_USER.id,
          name: request.name,
          description: request.description ?? null,
          entryPoint: null,
          playerConfig: null,
          equipment: emptyEquipment,
          hudSettings: null,
          sounds: {},
          story: emptyStory,
          overworldGroupId: null,
          createdAt: now,
          updatedAt: now,
        })
      }
      case 'PUT projects/:id/entry-point':
      case 'DELETE projects/:id/entry-point':
        return found(data.projects.find((project) => project.id === id), (project) => update(project, { entryPoint: (body as EntryPoint | undefined) ?? null }))
      case 'PUT projects/:id/hud-settings':
      case 'DELETE projects/:id/hud-settings':
        return found(data.projects.find((project) => project.id === id), (project) => update(project, { hudSettings: (body as HudSettings | undefined) ?? null }))
      case 'PUT projects/:id/sounds':
        return found(data.projects.find((project) => project.id === id), (project) => update(project, { sounds: body as ProjectSounds }))
      case 'PUT projects/:id/story': {
        const story = body as Story
        const project = data.projects.find((candidate) => candidate.id === id)
        if (project && story.revision !== project.story.revision) {
          return { status: 409, body: { message: 'The story was changed elsewhere in the meantime.' } }
        }
        return found(project, (stored) => update(stored, { story: { ...story, revision: story.revision + 1 } }))
      }
      case 'PUT projects/:id/player-config':
        return found(data.projects.find((project) => project.id === id), (project) => (
          update(project, { playerConfig: withStoredLoadout(body as PlayerConfig, project) })
        ))
      case 'PUT projects/:id/player-setup': {
        const { playerConfig, equipment } = body as { playerConfig: PlayerConfig; equipment: Equipment }
        const project = data.projects.find((candidate) => candidate.id === id)
        if (project && equipment.revision !== project.equipment.revision) {
          return { status: 409, body: { message: 'The equipment was changed elsewhere in the meantime.' } }
        }
        return found(project, (stored) => update(stored, {
          playerConfig: withStoredLoadout(playerConfig, stored),
          equipment: { ...equipment, revision: equipment.revision + 1 },
        }))
      }
      case 'GET projects/:id/maps':
        return { status: 200, body: data.maps.toSorted((left, right) => right.updatedAt.localeCompare(left.updatedAt)) }
      case 'POST projects/:id/maps': {
        const request = body as MapCreateRequest
        const now = nextTimestamp()
        return created(data.maps, makeMap(nextId++, request.name, {
          projectId: id,
          fightMusic: 'off',
          width: request.width ?? 20,
          height: request.height ?? 16,
          mapGroupId: request.mapGroupId ?? null,
          createdAt: now,
          updatedAt: now,
        }))
      }
      case 'GET projects/:id/map-groups': return { status: 200, body: data.mapGroups }
      case 'POST projects/:id/map-groups': {
        const request = body as MapGroupRequest
        if (request.isOverworld && data.mapGroups.some((group) => group.isOverworld)) return { status: 409 }
        const now = nextTimestamp()
        return created(data.mapGroups, { minCols: 4, minRows: 4, music: null, ...request, id: nextId++, projectId: id, createdAt: now, updatedAt: now })
      }
      case 'PUT map-groups/:id':
        return found(data.mapGroups.find((group) => group.id === id), (group) => update(group, body as MapGroupRequest))
      case 'PUT map-groups/:id/music':
        return found(data.mapGroups.find((group) => group.id === id), (group) => update<MapGroup>(group, body as Pick<MapGroup, 'music'>))
      case 'DELETE map-groups/:id':
        for (const map of data.maps.filter((candidate) => candidate.mapGroupId === id)) {
          update(map, { mapGroupId: null, gridCol: null, gridRow: null })
        }
        return remove(data.mapGroups, id)
      case 'GET projects/:id/tilesets': return { status: 200, body: data.tilesets }
      case 'GET projects/:id/source-images': return { status: 200, body: data.sourceImages }
      case 'POST projects/:id/source-images': {
        // Files with the same name have the same content in the tests.
        const { file } = body as { file: string }
        const known = data.sourceImages.find((image) => image.fileName === file)
        if (known) return { status: 200, body: known }
        data.sourceImages.unshift(makeSourceImage(nextId++, file))
        return { status: 200, body: data.sourceImages[0] }
      }
      case 'GET projects/:id/audio-clips': return { status: 200, body: data.audioClips }
      case 'POST projects/:id/audio-clips': {
        const { kind, file } = body as { kind: AudioKind; file: string }
        return created(data.audioClips, makeAudioClip(String(nextId++), file.replace(/\.[^.]*$/, ''), kind))
      }
      case 'PUT audio-clips/:id':
        return found(data.audioClips.find((clip) => clip.id === idText), (clip) => Object.assign(clip, body as { name: string }))
      case 'DELETE audio-clips/:id':
        data.audioClips = data.audioClips.filter((clip) => clip.id !== idText)
        return { status: 204 }
      case 'GET projects/:id/object-types': return { status: 200, body: data.objectTypes }
      case 'POST projects/:id/object-types': {
        const request = body as ObjectTypeRequest
        const now = nextTimestamp()
        return created(data.objectTypes, { spanX: 1, spanY: 1, ...request, id: String(nextId++), projectId: id, createdAt: now, updatedAt: now })
      }
      case 'GET projects/:id/enemy-types': return { status: 200, body: data.enemyTypes }
      case 'POST projects/:id/enemy-types': {
        const now = nextTimestamp()
        return created(data.enemyTypes, { ...(body as EnemyTypeRequest), id: String(nextId++), projectId: id, createdAt: now, updatedAt: now })
      }
      case 'PUT enemy-types/:id':
        return found(data.enemyTypes.find((type) => type.id === idText), (type) => update<EnemyType>(type, body as EnemyTypeRequest))
      case 'DELETE enemy-types/:id': {
        const type = data.enemyTypes.find((candidate) => candidate.id === idText)
        if (!type) return { status: 404 }
        const maps = data.maps.filter((map) => map.enemies.some(({ enemyTypeId }) => enemyTypeId === idText)).map(({ name }) => name)
        if (maps.length > 0) {
          return { status: 409, body: { message: `Enemy type "${type.name}" is still used on these maps: ${maps.join(', ')}. Remove these enemies first.` } }
        }
        data.enemyTypes = data.enemyTypes.filter((candidate) => candidate !== type)
        return { status: 204 }
      }
      case 'GET maps/:id': return found(data.maps.find((map) => map.id === id))
      case 'PUT maps/:id': {
        const map = data.maps.find((candidate) => candidate.id === id)
        if (!map) return { status: 404 }
        if ((body as MapUpdateRequest).version !== map.version) {
          return { status: 409, body: { message: 'The map was changed elsewhere in the meantime.' } }
        }
        const before = map.updatedAt
        const response = update<GameMap>(map, body as MapUpdateRequest)
        if (map.updatedAt !== before) map.version += 1
        return { status: 200, body: { ...response, version: map.version } }
      }
      case 'PUT maps/:id/group': {
        const request = body as AssignMapToGroupRequest
        const occupied = request.gridCol != null && data.maps.some((map) => (
          map.id !== id && map.mapGroupId === request.mapGroupId && map.gridCol === request.gridCol && map.gridRow === request.gridRow
        ))
        if (occupied) return { status: 409 }
        return found(data.maps.find((map) => map.id === id), (map) => update<GameMap>(map, request))
      }
      case 'PUT maps/:id/fight-music':
        return found(data.maps.find((map) => map.id === id), (map) => update<GameMap>(map, { fightMusic: (body as Pick<GameMap, 'music'>).music }))
      case 'PUT maps/:id/music':
        return found(data.maps.find((map) => map.id === id), (map) => update<GameMap>(map, body as Pick<GameMap, 'music'>))
      case 'DELETE maps/:id': return remove(data.maps, id)
      case 'GET maps/:id/events': return { status: 200, body: data.events.filter((event) => event.mapId === id) }
      case 'POST maps/:id/events': {
        const now = nextTimestamp()
        return created(data.events, { objectTypeId: null, ...(body as EventRequest), id: nextId++, mapId: id, createdAt: now, updatedAt: now })
      }
      case 'PUT events/:id':
        return found(data.events.find((event) => event.id === id), (event) => update(event, body as EventRequest))
      case 'DELETE events/:id': return remove(data.events, id)
      case 'POST projects/:id/tilesets': {
        const now = nextTimestamp()
        const request = { ...(body as TilesetRequest), createdAt: now, updatedAt: now }
        // Without an image, the backend creates an empty sheet that tiles are added to.
        return created(data.tilesets, request.imageUrl
          ? makeTileset(nextId++, '', 0, request)
          : makeComposedTileset(nextId++, '', [], [], request))
      }
      case 'DELETE tilesets/:id': return remove(data.tilesets, id)
      case 'GET tilesets/:id': return found(data.tilesets.find((tileset) => tileset.id === id))
      case 'PUT tilesets/:id':
        return found(data.tilesets.find((tileset) => tileset.id === id), (tileset) => update<Tileset>(tileset, body as TilesetRequest))
      default:
        unhandled.push(`${method} ${path}`)
        return { status: 501 }
    }
  }

  const sourceImages: Blob[] = []
  async function mockFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const form = init?.body instanceof FormData ? init.body : null
    const sourceImage = form?.get('sourceImage')
    if (sourceImage instanceof Blob) sourceImages.push(sourceImage)
    const request = new Request(input, form ? { ...init, body: null } : init)
    const method = request.method
    const path = new URL(request.url).pathname
    const multipart = form ?? (request.headers.get('content-type')?.startsWith('multipart/form-data') ? await request.formData() : null)
    const text = multipart ? '' : await request.text()
    const body: unknown = multipart ? readForm(multipart) : text ? JSON.parse(text) : undefined
    calls.push({ method, path, body })

    const rule = rules.get(`${method} ${path}`)
    const result = path === '/api/auth/logout'
      ? { status: 204 }
      : request.headers.get('authorization') !== `Bearer ${TEST_TOKEN}`
        ? { status: 401 }
        : rule?.status ? { status: rule.status, body: rule.body } : handle(method, path, body)
    // Serialized before the delay, so the response shows the state at the time of the request.
    const payload = 'body' in result ? JSON.stringify(result.body) : null

    const delay = rule?.delay
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
    return new Response(payload, { status: result.status, headers: { 'Content-Type': 'application/json' } })
  }

  return {
    data,
    calls,
    unhandled,
    fetch: mockFetch,
    sourceImages,
    /** Sets the delay (ms) or an error status for one route, e.g. `when('PUT /api/maps/1', { status: 500 })`. */
    when: (route: string, rule: ApiRule) => { rules.set(route, rule) },
    /** Bodies of all requests to one route, oldest first. */
    requests: <T = unknown>(route: string) => calls.filter((call) => `${call.method} ${call.path}` === route).map((call) => call.body as T),
    /** Bodies of all saves of a map, oldest first. */
    saves: (mapId: number) => calls.filter((call) => call.method === 'PUT' && call.path === `/api/maps/${mapId}`).map((call) => call.body as MapUpdateRequest),
    /** Changes the content of a map like another browser tab does. */
    changeMapElsewhere: (mapId: number, changes: Partial<GameMap>) => {
      const map = data.maps.find((candidate) => candidate.id === mapId)!
      update(map, { ...changes, version: map.version + 1 })
    },
    /** The map as it is stored on the server. */
    storedMap: (mapId: number) => {
      const map = data.maps.find((candidate) => candidate.id === mapId)
      if (!map) throw new Error(`Map ${mapId} is not stored`)
      return map
    },
  }
}

export type MockApi = ReturnType<typeof createMockApi>
