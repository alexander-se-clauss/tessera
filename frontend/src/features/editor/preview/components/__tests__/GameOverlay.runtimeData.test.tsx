import { act, type ComponentProps } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { pixelColor, stubCanvas } from '../../../__tests__/harness/canvasStub'
import { makeComposedTileset, makeEnemyType, makeMap, makeObjectType, makeTileGroup, makeTileset } from '../../../__tests__/harness/fixtures'
import { createTestStore } from '../../../__tests__/harness/renderEditor'
import type { GameEngine } from '../../engine/GameEngine'
import { makeFrame } from '../../../__tests__/harness/spriteDialog'
import { emptyEquipment } from '../../../model/equipment'
import { DEFAULT_HUD_OPTIONS } from '../../../model/hudSettings'
import { GameOverlay } from '../GameOverlay'

type Props = ComponentProps<typeof GameOverlay>
type EngineArguments = ConstructorParameters<typeof GameEngine>

const { engines } = vi.hoisted(() => ({ engines: [] as EngineArguments[] }))

vi.mock('../../engine/GameEngine', () => ({
  GameEngine: class {
    constructor(...args: EngineArguments) { engines.push(args) }
    start() {}
    pause() {}
    resume() {}
    stop() {}
  },
}))

const sprite: Props['sprite'] = {
  id: '1', projectId: '1', name: 'Hero', imageUrl: '/assets/hero.png', blockedColors: [], actions: [], baseFrameWidth: 16, baseFrameHeight: 16,
  columns: 1, rows: 1, states: [], createdAt: '', updatedAt: '',
}

beforeEach(() => { engines.length = 0 })

/** Opens the preview and returns what the engine gets. */
async function openPreview(props: Partial<Props>, { hold, damaged }: { hold?: string; damaged?: string[] } = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const images = stubCanvas({ damaged, sizes: { '/assets/hero.png': { width: 20, height: 10 } } })
  if (hold) images.hold(hold)
  const requested: string[] = []
  vi.stubGlobal('Image', class extends Image {
    get src() { return super.src }
    set src(path: string) {
      requested.push(path)
      super.src = path
    }
  })
  const root = createRoot(document.createElement('div'))
  const store = createTestStore()
  const render = (changes: Partial<Props> = {}) => act(async () => root.render(
    <Provider store={store}>
      <GameOverlay
        storyPhases={[]}
        map={makeMap(1, 'Village')} events={[]} tilesets={[]} objectTypes={[]} mapGroups={[]} maps={[]} sprite={sprite} sprites={[]} enemyTypes={[]} equipment={emptyEquipment} hudSettings={null} audioClips={[]} sounds={{}} spriteImageSrc="/assets/hero.png"
        spawnPoint={{ x: 0, y: 0 }} playerConfig={{ spriteId: 1, moveSpeed: 3, collisionBox: { offsetX: 0, offsetY: 0, width: 16, height: 16 } }}
        paused={false} onClose={() => {}} {...props} {...changes}
      />
    </Provider>,
  ))
  onTestFinished(async () => {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  })
  await render()
  return {
    images,
    requested,
    render,
    release: (path: string) => act(async () => { images.release(path) }),
    /** Each tile image by key: the section of a sheet, or the file of a single tile. */
    tiles: () => Object.fromEntries([...engines[0][3].tileImages].map(([key, image]) => (
      [key, image instanceof HTMLCanvasElement ? `${images.sectionsOn(image)} on ${image.width}x${image.height}` : new URL(image.src).pathname]
    ))),
  }
}

describe('tile images', () => {
  it('are cut out of a composed sheet, with the columns of the tileset', async () => {
    const sheet = makeComposedTileset(10, 'Terrain', ['2,1', '0,0'], [], { columns: 4, tileWidth: 8, tileHeight: 24 })
    const { tiles, requested } = await openPreview({ tilesets: [sheet] })
    expect(tiles()).toEqual({ '10:0': '/assets/10.png 0,0 8x24 on 8x24', '10:6': '/assets/10.png 16,24 8x24 on 8x24' })
    expect(requested).toEqual(['/assets/hero.png', '/assets/10.png'])
  })

  it('come from the sheet when a composed tileset also has single tiles', async () => {
    const both = { ...makeTileset(10, 'Both', 3), tileMap: { '1,0': {} } }
    const { tiles } = await openPreview({ tilesets: [both] })
    expect(tiles()).toEqual({ '10:1': '/assets/10.png 16,0 16x16 on 16x16' })
  })

  it.each([['without a tile map', undefined], ['with an empty tile map', {}]])('are single files for a tileset %s', async (_name, tileMap) => {
    const old = { ...makeTileset(11, 'Old', 2), tileMap }
    old.tiles[1] = { ...old.tiles[1], index: 7 }
    const { tiles, requested } = await openPreview({ tilesets: [old] })
    expect(tiles()).toEqual({ '11:0': '/assets/11-0.png', '11:7': '/assets/11-1.png' })
    expect(requested).toEqual(['/assets/hero.png', '/assets/11-0.png', '/assets/11-1.png'])
  })

  it('have no rows on a sheet without columns', async () => {
    const { tiles } = await openPreview({ tilesets: [makeComposedTileset(10, 'Terrain', ['1,2'], [], { columns: 0 })] })
    expect(tiles()).toEqual({ '10:1': '/assets/10.png 16,32 16x16 on 16x16' })
  })

  it('lose their blocked colors and deleted pixels, each tile its own', async () => {
    const tileMap = { '0,0': { deletedPixels: ['1,2'], blockedColors: [pixelColor(3, 4)] }, '1,0': {} }
    const { images } = await openPreview({ tilesets: [makeComposedTileset(10, 'Terrain', [], [], { tileMap })] })
    const { tileImages } = engines[0][3]
    const transparent = (key: '10:0' | '10:1') => images.transparentOn(tileImages.get(key) as HTMLCanvasElement)
    expect([transparent('10:0'), transparent('10:1')]).toEqual([['1,2', '3,4'], []])
  })

  it('are requested after the player sprite is loaded', async () => {
    const { release, requested } = await openPreview({ tilesets: [makeTileset(11, 'Old', 1)] }, { hold: '/assets/hero.png' })
    expect(requested).toEqual(['/assets/hero.png'])
    await release('/assets/hero.png')
    expect(requested).toEqual(['/assets/hero.png', '/assets/11-0.png'])
    expect(engines).toHaveLength(1)
  })
})

describe('the map', () => {
  const large = makeTileset(10, 'Large', 0, { tileWidth: 32, tileHeight: 24 })
  const normal = makeTileset(11, 'Normal', 0)

  it.each([['the first tileset', [large, normal], [32, 24]], ['its own', [normal, large], [16, 16]], ['its own, without a tileset', [], [16, 16]]])('has the tile size of %s', async (_name, tilesets, expected) => {
    const map = makeMap(1, 'Village')
    await openPreview({ map, tilesets })
    const [, engineMap] = engines[0]
    expect(engineMap).toEqual({ ...map, tileWidth: expected[0], tileHeight: expected[1] })
    expect(engineMap === map).toBe(expected[0] === 16)
    expect(map.tileWidth).toBe(16)
  })

  it('stays the one from the start when the editor shows another one', async () => {
    const map = makeMap(1, 'Village')
    const { render } = await openPreview({ map })
    await render({ map: makeMap(2, 'Forest'), tilesets: [large] })
    expect(engines).toHaveLength(1)
    expect(engines[0][1]).toBe(map)
  })
})

it('hitboxes and solid objects come from the settings of the tilesets', async () => {
  const walls = makeComposedTileset(20, 'Walls', ['0,0', '1,0'], [makeTileGroup('g', 'Wall', 'wall', 1, 1, ['1,0'])])
  await openPreview({ tilesets: [walls], objectTypes: [makeObjectType('floor', 'Floor', 0), makeObjectType('wall', 'Wall', 1)] })
  const { objectTypes, tileHitboxes, tilesets } = engines[0][3]
  expect([...tileHitboxes]).toEqual([['20:1', { offsetX: 0, offsetY: 0, width: 16, height: 16 }]])
  expect(objectTypes.map(({ config }) => config.defaultSolid)).toEqual([false, true])
  expect(tilesets).toEqual([walls])
})

it.each([['without', [], []], ['with', [pixelColor(0, 0)], expect.arrayContaining(['0,0', '12,9'])]])('the player sprite is a copy of the image %s blocked colors', async (_name, blockedColors, transparent) => {
  const { images } = await openPreview({ sprite: { ...sprite, blockedColors } })
  const [, , , , , engineSprite, image, spawnPoint] = engines[0]
  const canvas = image as HTMLCanvasElement
  expect([canvas.width, canvas.height, images.sectionsOn(canvas).split(' ')[0]]).toEqual([20, 10, '/assets/hero.png'])
  // The colors of neighboring pixels are within the tolerance.
  expect(images.transparentOn(canvas)).toEqual(transparent)
  expect(engineSprite).toMatchObject({ states: [], baseFrameWidth: 16, baseFrameHeight: 16 })
  expect(spawnPoint).toEqual({ x: 0, y: 0 })
})

it('the icon of an item is cut out of the sheet of its sprite, and a deleted sprite is no problem', async () => {
  const icon = (spriteId: number) => ({ spriteId, frame: makeFrame(4, 8, { pixelW: 5, pixelH: 9 }) })
  const { images } = await openPreview({
    sprites: [{ ...sprite, id: '7', imageUrl: '/assets/weapons.png' }],
    equipment: { ...emptyEquipment, items: [
      { id: 'sword', name: 'Sword', icon: icon(7), actionSetId: null },
      { id: 'lost', name: 'Lost', icon: icon(8), actionSetId: null },
      { id: 'plain', name: 'Plain', icon: null, actionSetId: null },
    ] },
  })
  const icons = [...engines[0][3].itemIcons!]
  expect(icons.map(([id, canvas]) => [id, images.sectionsOn(canvas)])).toEqual([['sword', '/assets/weapons.png 4,8 5x9']])
})

describe('TESS-410: enemies', () => {
  const slime = { ...sprite, id: '5', name: 'Slime', imageUrl: '/assets/slime.png' }
  const enemyTypes = [makeEnemyType('7', 'Slime', { spriteId: 5 }), makeEnemyType('8', 'Guard', { spriteId: 5, config: { moveSpeed: null, collisionBox: null, movement: null, touchDamage: null, hitPoints: null, immuneTags: null, senses: null, attacks: null } }), makeEnemyType('9', 'Lost', { spriteId: 99 })]

  it('get the sprite and complete settings, and each sheet is loaded once', async () => {
    const { requested } = await openPreview({ sprites: [slime], enemyTypes })
    const kinds = engines[0][3].enemyKinds!
    expect([...kinds.keys()]).toEqual(['7', '8'])
    expect(kinds.get('7')).toMatchObject({ sprite: slime, moveSpeed: 2, movement: { type: 'wander', radius: 3 } })
    expect(kinds.get('8')).toMatchObject({ moveSpeed: 2, collisionBox: { width: 12, height: 10 }, movement: { type: 'stand' } })
    expect(requested.filter((path) => path === '/assets/slime.png')).toHaveLength(1)
  })

  it('TESS-413: get the held art of their attacks, but not that of other actions', async () => {
    const holding = (id: string, spriteId: number) => ({
      id, name: id, sequences: { right: { steps: [{ id: `${id}1`, duration: 100, body: null, held: { spriteId, frame: makeFrame(0, 0), offsetX: 0, offsetY: 0, order: 'front' as const } }] } },
    })
    const attacks = [{ id: 'a', name: 'Stab', range: 1, cooldown: 0, sequence: [{ type: 'pause' as const, duration: 100 }, { type: 'action' as const, spriteActionId: 'stab', damage: 1, contactAreas: {} }] }]
    const type = makeEnemyType('7', 'Slime', { spriteId: 5 })
    const armed = { ...slime, actions: [holding('stab', 7), holding('dance', 8)] }
    const others = [7, 8].map((id) => ({ ...sprite, id: String(id), imageUrl: `/assets/${id}.png` }))
    await openPreview({ sprites: [armed, ...others], enemyTypes: [{ ...type, config: { ...type.config, attacks } }] })
    expect([...engines[0][3].heldImages!.keys()]).toEqual([7])
    expect(engines[0][3].enemyKinds!.get('7')!.attacks).toEqual(attacks)
  })

  it('keep the preview from starting if their image is damaged', async () => {
    await openPreview({ sprites: [slime], enemyTypes }, { damaged: ['/assets/slime.png'] })
    expect(engines).toEqual([])
  })
})

describe('TESS-452: NPCs', () => {
  const villager = { ...sprite, id: '5', name: 'Villager', imageUrl: '/assets/villager.png' }
  const elder = { ...sprite, id: '6', name: 'Elder', imageUrl: '/assets/elder.png' }
  const unused = { ...sprite, id: '7', name: 'Unused', imageUrl: '/assets/unused.png' }
  const npc = (id: string, spriteId: number) => ({ id, spriteId, x: 1, y: 1, facing: 'down' as const })
  const map = makeMap(1, 'Village', { npcs: [npc('a', 5), npc('b', 5)] })
  const maps = [map, makeMap(2, 'Cave', { npcs: [npc('c', 6)] })]
  // The events of the other map.
  beforeEach(() => { vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] })) })

  it('load each sprite once, also of the other maps, and no others', async () => {
    const { requested } = await openPreview({ map, maps, sprites: [villager, elder, unused] })
    expect([...engines[0][3].npcSprites!.keys()]).toEqual([5, 6])
    expect(requested.toSorted()).toEqual(['/assets/elder.png', '/assets/hero.png', '/assets/villager.png'])
  })

  it('do not keep the preview from starting if their image is damaged', async () => {
    await openPreview({ map, maps, sprites: [villager, elder] }, { damaged: ['/assets/villager.png'] })
    expect([...engines[0][3].npcSprites!.keys()]).toEqual([6])
  })
})

describe('TESS-525: sprites that only parts are cut from', () => {
  const part = (spriteId: number) => ({ spriteId, frame: makeFrame(0, 0), offsetX: 0, offsetY: 0, order: 'front' as const })
  const withPart = (spriteId: number) => [{ id: 'idle', name: 'idle', tag: 'idle' as const, frames: [makeFrame(0, 0, { parts: [part(spriteId)] })] }]
  const [villager, hat, cape, unused] = ['villager', 'hat', 'cape', 'unused'].map((name, index) => ({ ...sprite, id: String(5 + index), name, imageUrl: `/assets/${name}.png` }))

  it('are loaded with the sprites that use them', async () => {
    const { requested } = await openPreview({
      map: makeMap(1, 'Village', { npcs: [{ id: 'a', spriteId: 5, x: 1, y: 1, facing: 'down' }] }),
      sprite: { ...sprite, states: withPart(7) }, sprites: [{ ...villager, states: withPart(6) }, hat, cape, unused],
    })
    expect([...engines[0][3].npcSprites!.keys()]).toContain(6)
    expect([...engines[0][3].heldImages!.keys()]).toContain(7)
    expect(requested.toSorted()).toEqual(['/assets/cape.png', '/assets/hat.png', '/assets/hero.png', '/assets/villager.png'])
  })
})

describe('TESS-524: destruction effects', () => {
  const effect = (spriteId: number) => ({ destructible: true, hitPoints: 1, defeatStateId: null, responses: [], destructionEffect: { spriteId, stateId: 'puff', offsetX: 0, offsetY: 0 } })
  const types = [makeObjectType('bush', 'Bush', 0), makeObjectType('pot', 'Pot', 1), makeObjectType('jar', 'Jar', 2)].map((type) => ({ ...type, tilesetId: 20 }))
  const plants = makeComposedTileset(20, 'Plants', ['0,0', '1,0', '2,0'], [makeTileGroup('g', 'Plants', 'object', 3, 1, ['0,0', '1,0', '2,0'], {
    tileOverrides: { 1: { contactReactions: effect(5) }, 2: { contactReactions: effect(5) }, 3: { contactReactions: effect(6) } },
  })])
  const [puff, dust, unused] = ['puff', 'dust', 'unused'].map((name, index) => ({ ...sprite, id: String(5 + index), name, imageUrl: `/assets/${name}.png` }))

  it('of all tiles are loaded once, and a damaged sheet does not keep the preview from starting', async () => {
    const { requested } = await openPreview({ tilesets: [plants], objectTypes: types, sprites: [puff, dust, unused] }, { damaged: ['/assets/dust.png'] })
    expect([...engines[0][3].effectSprites!.keys()]).toEqual([5])
    expect(requested.filter((path) => /puff|dust|unused/.test(path)).toSorted()).toEqual(['/assets/dust.png', '/assets/puff.png'])
  })
})

describe('the icons of the HUD', () => {
  const icon = (spriteId: number, changes = {}) => ({ spriteId, frame: makeFrame(4, 8, { pixelW: 16, pixelH: 16, ...changes }) })
  const sprites = [{ ...sprite, id: '7', imageUrl: '/assets/icons.png' }, { ...sprite, id: '8', imageUrl: '/assets/broken.png' }]

  it('are ready when the game starts, except for the ones that cannot be shown', async () => {
    const hudSettings = { icons: { rupee: icon(7), fullHeart: icon(7, { pixelX: 60 }), smallKey: icon(8), bossKey: icon(9) } }
    const { images, release } = await openPreview({ sprites, hudSettings }, { hold: '/assets/icons.png', damaged: ['/assets/broken.png'] })
    expect(engines).toEqual([])
    await release('/assets/icons.png')
    const { hudIcons } = engines[0][3]
    expect(Object.entries(hudIcons!).map(([name, canvas]) => [name, images.sectionsOn(canvas), canvas.width, canvas.height]))
      .toEqual([['rupee', '/assets/icons.png 4,8 16x16', 8, 8]])
  })

  it('come from the project of this start', async () => {
    await openPreview({ sprites, hudSettings: { icons: { rupee: icon(7) } } })
    await openPreview({ sprites, hudSettings: null })
    expect(engines.map(([, , , assets]) => Object.keys(assets.hudIcons!))).toEqual([['rupee'], []])
  })

  it('have the options of the project, with the defaults for the missing ones', async () => {
    await openPreview({ hudSettings: { showKeys: false } })
    expect(engines[0][3].hudOptions).toEqual({ ...DEFAULT_HUD_OPTIONS, showKeys: false })
  })
})
