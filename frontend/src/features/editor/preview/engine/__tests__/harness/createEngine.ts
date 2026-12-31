import { onTestFinished, vi } from 'vitest'
import { makeMap } from '../../../../__tests__/harness/fixtures'
import type { Equipment } from '../../../../model/equipment'
import type { SpriteAction } from '../../../../model/spriteActions'
import type { EntryPoint, GameMap, MapEvent, MapGroup, ObjectStateTransition, ObjectType, PlayerConfig, Tileset, TransitionRule } from '../../../../model/types'
import type { SpriteDefinition, SpriteState } from '../../../../sprites/types/sprite'
import { GameEngine } from '../../GameEngine'
import { drawHud, hudValues } from '../../hud'
import { mapOverview } from '../../mapOverview'
import { drawPauseMenu } from '../../pauseMenuDrawing'
import type { GameEngineApi, GameEngineAssets, TileHitboxMap, TileImageMap } from '../../types'
import { pixelCanvas } from './pixelCanvas'

export const TILE = 16

type Drawn = { inverted?: boolean; name: string; x: number; y: number }
type NamedImage = { name: string; width: number; height: number }

type EngineOptions = {
  map?: GameMap
  /** Saved maps of the group. Their grid position decides which ones are neighbors. */
  maps?: GameMap[]
  events?: MapEvent[]
  projectEvents?: MapEvent[]
  objectTypes?: ObjectType[]
  tilesets?: Tileset[]
  /** Names of tile images by key, e.g. { '1:0': 'grass' }. The names appear in `drawn`. */
  images?: Record<string, string>
  hitboxes?: TileHitboxMap
  water?: GameEngineAssets['waterTiles']
  spawn?: Omit<EntryPoint, 'mapId'>
  /** The walking area is the whole collision box unless it is given. */
  player?: Partial<PlayerConfig>
  frame?: { width: number; height: number }
  api?: Partial<GameEngineApi>
  equipment?: Equipment
  /** Animations of the player sprite. */
  actions?: SpriteAction[]
  /** States of the player sprite. Default: "idle" with one frame. */
  states?: SpriteState[]
  heldImages?: GameEngineAssets['heldImages']
  mapGroups?: MapGroup[]
  hudIcons?: GameEngineAssets['hudIcons']
  hudOptions?: GameEngineAssets['hudOptions']
  enemyKinds?: GameEngineAssets['enemyKinds']
  npcSprites?: GameEngineAssets['npcSprites']
  effectSprites?: GameEngineAssets['effectSprites']
  random?: GameEngineAssets['random']
  storyPhases?: GameEngineAssets['storyPhases']
}

/** A map of the group 1 at the given grid position. */
export function groupMap(id: number, gridCol: number, gridRow: number, overrides: Partial<GameMap> = {}, tiles: Parameters<typeof makeMap>[3] = {}): GameMap {
  return makeMap(id, `Map ${id}`, { mapGroupId: 1, gridCol, gridRow, ...overrides }, tiles)
}

/** An engine that is not started: `advance` and `render` replace the animation frames. */
export function createEngine({
  map = makeMap(1, 'Test'), maps = [], events = [], projectEvents, objectTypes = [], tilesets = [], images = {}, hitboxes = new Map(), water,
  spawn = { x: 0, y: 0 }, player = {}, frame = { width: TILE, height: TILE }, api = {}, equipment, actions = [], states, heldImages, mapGroups = [], hudIcons, hudOptions, enemyKinds, npcSprites, effectSprites, random, storyPhases,
}: EngineOptions = {}) {
  const drawnOn = recordDrawing()
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    void init
    return { ok: true, json: async () => structuredClone(respond(url, maps.map((saved) => withTestRules(saved, objectTypes)))) }
  })
  vi.stubGlobal('fetch', request)

  const image = (name: string): NamedImage => ({ name, width: TILE, height: TILE })
  const tileImages = new Map(Object.entries(images).map(([key, name]) => [key, image(name)])) as unknown as TileImageMap
  const sprite: SpriteDefinition = {
    id: '1', projectId: '1', name: 'Hero', imageUrl: '', blockedColors: [], actions, baseFrameWidth: frame.width, baseFrameHeight: frame.height,
    columns: 1, rows: 1, createdAt: '', updatedAt: '',
    states: states ?? [{ id: 'idle', name: 'idle', tag: 'idle', frames: [{ row: 0, col: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 100 }] }],
  }
  const collisionBox = player.collisionBox ?? { offsetX: 0, offsetY: 0, width: TILE, height: TILE }
  const canvas = document.createElement('canvas')
  canvas.width = 160
  canvas.height = 144
  // Gameplay tests choose Respawn immediately unless they supply their own outcome handler.
  const engine: GameEngine = new GameEngine(
    canvas, withTestRules(map, objectTypes), events, { tilesets, objectTypes, tileImages, tileHitboxes: hitboxes, waterTiles: water, equipment, heldImages, mapGroups, maps, projectEvents, hudIcons, hudOptions, enemyKinds, npcSprites, effectSprites, random, storyPhases }, { authToken: 'token', onOutcome: () => engine.respawn(), ...api },
    sprite, image('player') as unknown as HTMLCanvasElement, spawn,
    { spriteId: 1, moveSpeed: 4, pushDuration: 0.15, invincibleDuration: 0.8, collisionBox, walkingArea: collisionBox, ...player },
  )
  onTestFinished(() => {
    engine.stop()
    vi.unstubAllGlobals()
  })

  const key = (type: 'keydown' | 'keyup') => (name: string) => { window.dispatchEvent(new KeyboardEvent(type, { key: name })) }
  const press = key('keydown')
  const release = key('keyup')
  return {
    engine,
    request,
    player: engine['player'],
    state: engine['playerState'],
    press,
    release,
    tap: (name: string) => { press(name); release(name) },
    /** Runs the game for some time, in frames of at most 20 ms. */
    advance: (seconds: number) => {
      for (let rest = seconds; rest > 1e-9; rest -= 0.02) engine['update'](Math.min(rest, 0.02))
    },
    /** Waits until all requests are answered. */
    settle: () => new Promise((resolve) => setTimeout(resolve, 0)),
    mapId: () => engine['map'].id,
    find: (id: string) => engine['map'].objects.find((object) => object.id === id)!,
    /** The pixels of the HUD right now. */
    hud: () => {
      const canvas = pixelCanvas(160, 16)
      drawHud(canvas.ctx, hudValues(engine['playerState'], engine['map'], mapGroups, engine['menu'].items.usableSlots), hudIcons, hudOptions)
      return canvas
    },
    /** The pixels of the open menu right now. */
    menuPixels: () => {
      const canvas = pixelCanvas()
      const state = engine['playerState']
      drawPauseMenu(canvas.ctx, engine['menu'], hudValues(state, engine['map'], mapGroups, engine['menu'].items.usableSlots), mapOverview(engine['map'], mapGroups, maps, state), hudIcons)
      return canvas
    },
    /** Everything visible on the canvas below the HUD, in drawing order. */
    drawn: (): Drawn[] => {
      engine['render']()
      return drawnOn(canvas).map((item) => ({ ...item, y: item.y - 16 }))
    },
  }
}

/** Gives the rule of `withRules` to the objects that have none. An object has one rule for all transitions. */
export function withTestRules(map: GameMap, objectTypes: ObjectType[]): GameMap {
  const objects = map.objects.map((object) => {
    const transitions = (objectTypes.find(({ id }) => id === object.objectTypeId)?.config.stateTransitions ?? []) as Array<ObjectStateTransition & Partial<TransitionRule>>
    const rules = transitions.flatMap(({ condition, requirement }) => (condition ? [{ condition, requirement }] : []))
    if (object.properties.transitionRule || rules.length === 0) return object
    if (rules.length < transitions.length || new Set(rules.map((rule) => JSON.stringify(rule))).size > 1) throw new Error(`The transitions of "${object.id}" need the same rule`)
    return { ...object, properties: { ...object.properties, transitionRule: rules[0] } }
  })
  return { ...map, objects }
}

function respond(url: string, maps: GameMap[]) {
  const { pathname, searchParams } = new URL(url, 'http://localhost')
  if (pathname.endsWith('/events')) return [] as MapEvent[]
  if (pathname.startsWith('/api/maps/')) return maps.find((map) => pathname === `/api/maps/${map.id}`)
  const col = Number(searchParams.get('col'))
  const row = Number(searchParams.get('row'))
  const at = (x: number, y: number) => {
    const map = maps.find((candidate) => candidate.gridCol === x && candidate.gridRow === y)
    return map ? { mapId: map.id } : null
  }
  return { north: at(col, row - 1), south: at(col, row + 1), west: at(col - 1, row), east: at(col + 1, row) }
}

/** Replaces the 2D context until the test ends. Records which images are drawn where. */
function recordDrawing() {
  const contents = new Map<unknown, Drawn[]>()
  const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    const items: Drawn[] = []
    contents.set(this, items)
    let offset = { x: 0, y: 0 }
    const saved: Array<{ offset: typeof offset; filter: string }> = []
    const context = {
      fillStyle: '', filter: 'none',
      save: () => { saved.push({ offset, filter: context.filter }) },
      restore: () => { const state = saved.pop()!; offset = state.offset; context.filter = state.filter },
      translate: (x: number, y: number) => { offset = { x: offset.x + x, y: offset.y + y } },
      scale: () => {},
      clearRect: () => { items.length = 0 },
      fillRect: (_x: number, _y: number, width: number, height: number) => {
        if (width === this.width && height === this.height && !context.fillStyle.startsWith('rgba')) items.length = 0
      },
      strokeRect: () => {}, rect: () => {}, clip: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {}, stroke: () => {}, fillText: () => {},
      measureText: (text: string) => ({ width: text.length * 4 }),
      drawImage: (image: NamedImage, ...numbers: number[]) => {
        const [x, y] = numbers.slice(4)
        items.push({ ...(context.filter === 'invert(100%)' && { inverted: true }), name: image.name, x: x + offset.x, y: y + offset.y })
      },
    }
    return context as unknown as RenderingContext
  } as typeof HTMLCanvasElement.prototype.getContext)
  onTestFinished(() => spy.mockRestore())
  return (canvas: HTMLCanvasElement) => contents.get(canvas) ?? []
}
