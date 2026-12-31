import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import '../../src/index.css'
import { appRoutes } from '../../src/app/routes'
import { store } from '../../src/app/store'
import { setCredentials } from '../../src/features/auth/model/authSlice'
import { HERO_ID, makeComposedTileset, makeEditorData, makeEnemyType, makeEvent, makeMap, makeObject, makeObjectType, makeSourceImage, makeTileGroup, OVERWORLD_ID, PROJECT_ID, TERRAIN_ID } from '../../src/features/editor/__tests__/harness/fixtures'
import { createMockApi, TEST_TOKEN, TEST_USER } from '../../src/features/editor/__tests__/harness/mockApi'
import { setActiveProjectId } from '../../src/features/editor/model/editorSlice'
import { addMeadow } from './meadow'
import { addStoryVillage } from './storyVillage'

/** The real app with a backend in memory. `?path=` is the first page. Every page except login and registration has a user. */
const path = new URLSearchParams(location.search).get('path') ?? '/dashboard'

const data = makeEditorData()
const tileFrame = (x: number) => ({ col: 0, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, pixelX: x, pixelY: 0, pixelW: 16, pixelH: 16, duration: 120 })

// An object tile with every kind of setting: states, transitions and reactions.
const stateDefs = [
  { id: 'closed', name: 'Closed', collision: 'solid', sprite: { tileIndex: 3, x: 0, y: 0 } },
  { id: 'open', name: 'Open', collision: 'passable', sprite: { tileIndex: 2, x: 0, y: 0 } },
]
const chest = {
  isStateful: true, stateDefs, stateTransitions: [
    { id: 'opens', fromStateId: 'closed', toStateId: 'open' },
    { id: 'closes', fromStateId: 'open', toStateId: 'closed' },
  ],
  contactReactions: { destructible: true, hitPoints: 2, defeatStateId: 'open', destructionEffect: { spriteId: HERO_ID, stateId: 'idle', offsetX: 0, offsetY: -4 }, responses: [{ contactTag: 'blade', type: 'damage' }, { contactTag: 'fire', type: 'switch_state', stateId: 'open' }] },
}
data.tilesets.push(makeComposedTileset(40, 'Outdoor', ['0,0', '1,0', '2,0', '3,0'], [
  makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0', '1,0']),
  makeTileGroup('chests', 'Chests', 'object', 1, 1, ['3,0'], { tileOverrides: { 4: chest } }),
]))

data.sourceImages.push(makeSourceImage(1, 'tiles.png'))

const hero = data.tilesets.find(({ id }) => id === HERO_ID)!
hero.imageUrl = `/assets/${HERO_ID}.png`
hero.metadata = {
  frameWidth: 16, frameHeight: 16,
  states: [{ id: 'idle', name: 'idle', tag: 'idle', frames: [tileFrame(0), tileFrame(16)] }],
  actions: [{ id: 'swing', name: 'Swing', sequences: { down: { steps: [{ id: 'd1', duration: 100, body: null, held: null }] } } }],
}

const slime = makeEnemyType('7', 'Slime')
data.enemyTypes = [{
  ...slime,
  config: {
    ...slime.config, immuneTags: ['fire', 'blade', 'explosion', 'thunder', 'water'],
    attacks: [{ id: 'bite', name: 'Bite', range: 1, cooldown: 1000, sequence: [{ type: 'pause', duration: 200 }] }],
  },
}]

// A loot chest, and a trigger that nothing sends.
const [crate] = data.maps[0].objects!
crate.properties = {
  ...crate.properties,
  interaction: { type: 'collect', lootType: 'rupee', lootAmount: 5 },
  listener: { triggerId: 'lost lever', spawns: true },
}

// A shop with two outcomes.
data.events.push(makeEvent(600, 4, 0, { type: 'message', name: 'Seller', properties: { dialog: {
  entryId: 'offer',
  nodes: [
    {
      id: 'offer', text: 'A potion?', choices: [
        { id: 'buy', label: 'Buy', nextId: 'thanks', failureId: 'poor', requests: [{ itemType: 'rupee', amount: 10, action: 'handover' }] }, { id: 'leave', label: 'Leave' },
      ],
    },
    { id: 'thanks', text: 'Thank you!' },
    { id: 'poor', text: 'Come back later.', nextId: 'offer' },
  ],
} } }))

// An item to trade with. Only on request, because other tests need a project without items.
if (path.includes('items=sword')) data.projects[0].equipment = { revision: 1, items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: null }], actionSets: [] }

// Named phases, only on request, too. In the second one, the crate is gone.
if (path.includes('story=')) {
  const none = { added: [], changed: [], removed: [] }
  data.projects[0].story = { revision: 1, phases: [{ id: 'search', name: 'Search' }, { id: 'homecoming', name: 'Homecoming' }] }
  data.maps[0].phases = [{ phaseId: 'homecoming', enemies: none, npcs: none, objects: { ...none, removed: [crate.id] } }]
}

// It neither walks nor hurts, because other tests play on this map.
const statue = makeEnemyType('8', 'Statue')
data.enemyTypes.push({ ...statue, config: { ...statue.config, movement: { type: 'stand' }, touchDamage: 0 } })
data.maps[0].enemies = [{ id: 'statue', enemyTypeId: '8', x: 4, y: 2, facing: 'down', returns: 'never', isBoss: true }]
data.events.push(makeEvent(601, 4, 3, { type: 'sound', name: 'sound', properties: { activation: 'on_enter', sound: { action: 'music' } } }))
data.events.push(makeEvent(602, 3, 3, { type: 'trigger', name: 'Lock', properties: { interaction: { type: 'item', itemType: 'small_key', triggerId: 'unlocked' } } }))

data.maps[0].npcs = [{ id: 'seller', spriteId: HERO_ID, x: 0, y: 2, facing: 'down', messageId: 600 }]

// A closed chest that opens with the action key, but has no loot yet.
data.objectTypes.push({ ...makeObjectType('102', 'Chest', 3), tilesetId: 40 })
const placedChest = makeObject('chest-1', '102', 2, 1)
data.maps[0].objects!.push({ ...placedChest, properties: { ...placedChest.properties, transitionRule: { condition: 'on_interact' } } })

// A frame with three pictures, only on request.
if (path.includes('parts=1')) {
  const part = (x: number, offsetX: number, offsetY: number, order: string) => ({ spriteId: null, frame: tileFrame(x), offsetX, offsetY, order })
  data.tilesets.find(({ id }) => id === HERO_ID)!.metadata!.states = [{ id: 'idle', name: 'idle', tag: 'idle', frames: [{ ...tileFrame(0), parts: [part(16, 9, -5, 'front'), part(32, -7, 4, 'back')] }] }]
}

// Three objects of one tile and three enemies of one type, only on request.
if (path.includes('drops=siblings')) {
  data.maps[0].objects!.push(...[0, 1, 2].map((x) => ({ ...makeObject(`bush-${x}`, '102', x, 0) })))
  data.maps[0].enemies.push(...[1, 2, 3].map((x) => ({ id: `statue-${x}`, enemyTypeId: '8', x, y: 2, facing: 'down' as const, returns: 'never' as const })))
}

// Other maps, only on request.
if (path.includes('village=')) addStoryVillage(data)
if (path.includes('meadow=')) addMeadow(data)

// The open map in the middle of a full group. The names tell the place of the others: "map 0 2" is in column 0 of row 2.
if (path.includes('group=')) {
  const placeOf = (gridCol: number, gridRow: number) => ({ mapGroupId: OVERWORLD_ID, gridCol, gridRow })
  const background = Array.from({ length: 20 }, (_, index) => ({ x: index % 5, y: Math.floor(index / 5), tilesetId: TERRAIN_ID, tileIndex: 1 }))
  Object.assign(data.maps[0], placeOf(1, 1))
  for (let cell = 0; cell < 9; cell++) {
    const [col, row] = [cell % 3, Math.floor(cell / 3)]
    if (cell !== 4) data.maps.push(makeMap(100 + cell, `map ${col} ${row}`, placeOf(col, row), { background }))
  }
}

// "Test from here", only on request.
if (path.includes('start=test')) data.maps[0].spawnPoint = { x: 3, y: 2 }

// Long names and deep dialog paths, only on request.
if (path.includes('tree=long')) {
  data.mapGroups[0].name = 'The overworld with a name that does not fit'
  data.maps[0].mapGroupId = data.mapGroups[0].id
  data.maps[0].name = 'The village with a name that does not fit either'
  const steps = Array.from({ length: 7 }, (_, index) => ({
    id: `step${index}`, text: `Step ${index} with a text that is much too long for a single line`,
    choices: [{ id: 'on', label: 'Go on', nextId: index < 6 ? `step${index + 1}` : 'step0' }, { id: 'back', label: 'Ask again', nextId: 'step1' }],
  }))
  data.events.find(({ id }) => id === 600)!.properties = { dialog: { entryId: 'step0', nodes: steps } }
}

// A reloaded page goes on with what it has stored. New IDs start again, so create nothing after that.
const KEPT_DATA = 'browser-test-data'
const kept = sessionStorage.getItem(KEPT_DATA)
const api = createMockApi(kept ? JSON.parse(kept) as typeof data : data)
window.addEventListener('pagehide', () => sessionStorage.setItem(KEPT_DATA, JSON.stringify(api.data)))
window.fetch = api.fetch

if (path !== '/login' && path !== '/register') {
  store.dispatch(setCredentials({ token: TEST_TOKEN, user: TEST_USER }))
  store.dispatch(setActiveProjectId(PROJECT_ID))
}

createRoot(document.getElementById('root')!).render(
  <Provider store={store}>
    <RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />
  </Provider>,
)
