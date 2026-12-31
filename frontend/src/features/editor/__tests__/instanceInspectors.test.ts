// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { editorApi } from '../api/editorApi'
import { emptyEquipment, type Item } from '../model/equipment'
import type { ContactReactions } from '../model/contactReactions'
import type { MapEvent, ResetBehavior } from '../model/types'
import { LABELS } from './harness/elements'
import { CRATE_TILE, defineStates, type EditorData, makeAudioClip, makeEvent, makeObject, makeTileGroup, PROPS_ID, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor } from './harness/renderEditor'

const ITEMS: Item[] = [['sword', 'Iron sword'], ['bow', 'Bow']].map(([id, name]) => ({ id, name, icon: null, actionSetId: null }))
const CRATE = [3, 1] as const
const TABLE = [0, 3] as const
const EMPTY = [2, 0] as const
const UPDATE_EVENT = 'PUT /api/events/500'

async function setup(tab: 'Objects' | 'Events', events: MapEvent[] = [], items: Item[] = [], changeData?: (data: EditorData) => void) {
  const app = await renderEditor({ data: (data) => {
    data.audioClips.push(makeAudioClip('storm', 'Storm', 'music'), makeAudioClip('bell', 'Bell', 'effect'))
    data.events = events
    data.projects[0].equipment = { ...emptyEquipment, items }
    changeData?.(data)
  } })
  const { editor } = app
  await editor.selectTab(tab)
  await editor.selectTool('Select')

  const select = (label: string) => {
    const caption = [...document.querySelectorAll(LABELS)].find((element) => element.textContent === label)
    return caption!.parentElement!.querySelector('[role="combobox"]')!
  }
  return {
    ...app,
    isDisabled: (label: string) => select(label).getAttribute('aria-disabled') === 'true',
    chosen: (label: string) => select(label).textContent,
    async choose(label: string, option: string) {
      await act(async () => { select(label).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })) })
      const entry = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((element) => element.textContent === option)
      await act(async () => { entry!.click() })
      // The menu closes with an animation.
      await editor.wait(500)
    },
    toggleConsume: () => act(async () => { document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click() }),
    hasField: (label: string) => [...document.querySelectorAll(LABELS)].some((element) => element.textContent === label),
  }
}

describe('object settings', () => {
  it('TESS-442, TESS-543: keep the transition rule and the initial state after a reload', async () => {
    const requirement = { item: 'small_key', consume: true }
    const { api, choose, chosen, editor, hasField, store } = await setup('Objects', [], [], (data) => {
      defineStates(data, CRATE_TILE, {
        stateDefs: ['Closed', 'Open'].map((name) => ({ id: name.toLowerCase(), name, sprite: { tileIndex: 0 }, collision: 'solid' })),
        stateTransitions: [{ id: 'opens', fromStateId: 'closed', toStateId: 'open' }, { id: 'closes', fromStateId: 'open', toStateId: 'closed' }],
      })
      const crate = data.maps.find(({ id }) => id === VILLAGE_ID)!.objects.find(({ id }) => id === 'crate-1')!
      crate.properties.transitionRule = { condition: 'on_interact', requirement }
    })
    await editor.click(CRATE)
    expect([chosen('Condition'), chosen('Initial state'), hasField('Required item')]).toEqual(['On interact', 'Closed', true])
    await editor.wait(AUTOSAVE_DELAY + 100)
    expect(api.calls).toEqual([])
    await choose('Condition', 'On touched')
    await choose('Initial state', 'Open')
    await editor.wait(AUTOSAVE_DELAY + 100)
    const { properties } = api.saves(VILLAGE_ID).at(-1)!.objects.find(({ id }) => id === 'crate-1')!
    expect(properties).toMatchObject({ initialStateId: 'open', transitionRule: { condition: 'on_touched', requirement } })
    for (const key of ['currentState', 'resetBehavior']) expect(properties).not.toHaveProperty(key)

    await editor.click(EMPTY)
    await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
    await editor.wait(1000)
    await editor.click(CRATE)
    expect([chosen('Condition'), chosen('Initial state'), hasField('Required item')]).toEqual(['On touched', 'Open', true])
  })

  it('belong to the selected object, and are saved with the map', async () => {
    const { api, choose, chosen, editor } = await setup('Objects')
    await editor.click(CRATE)
    await choose('Type', 'Trigger')
    await editor.typeInto('Fire trigger ID', 'gate')
    await editor.click(TABLE)
    expect(chosen('Type')).toBe('None')
    await editor.click(CRATE)
    expect(chosen('Type')).toBe('Trigger')
    expect(editor.fieldValue('Fire trigger ID')).toBe('gate')

    await editor.wait(AUTOSAVE_DELAY + 100)
    const objects = api.storedMap(VILLAGE_ID).objects
    expect(objects.map(({ id, properties }) => [id, properties.interaction])).toEqual([['crate-1', { type: 'trigger', triggerId: 'gate' }], ['table-1', null]])
  })

  it('TESS-526: follow the reset of the tile unless they have an override, also after a reload', async () => {
    const contactReactions: ContactReactions = { destructible: true, hitPoints: 1, defeatStateId: null, responses: [{ contactTag: 'blade', type: 'damage' }] }
    const older = (id: string, y: number, resetBehavior?: ResetBehavior) => {
      const object = makeObject(id, '100', 3, y)
      return { ...object, properties: { ...object.properties, dialogue: id, resetBehavior } }
    }
    const { api, choose, chosen, editor, store } = await setup('Objects', [], [], (data) => {
      data.tilesets.find(({ id }) => id === PROPS_ID)!.groups = [makeTileGroup('bushes', 'Bushes', 'object', 1, 1, ['0,0'], { tileOverrides: { 1: { contactReactions } } })]
      data.maps[0].objects = [older('missing', 0), older('never', 1, 'never'), older('group', 2, 'on_group_exit')]
    })
    const reload = async () => {
      await editor.click(EMPTY)
      await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
      await editor.wait(1000)
    }
    const shown = async () => {
      const result = []
      for (const y of [0, 1, 2]) {
        await editor.click([3, y])
        result.push(document.body.textContent!.match(/From the tile: (On leaving the map group|On leaving the map|On respawn|Never)/)?.[1] ?? `own: ${chosen('Reset behavior')}`)
      }
      return result
    }
    const MAP = 'On leaving the map'
    expect(await shown()).toEqual([MAP, MAP, MAP])
    await reload()
    expect(await shown()).toEqual([MAP, MAP, MAP])
    // Loading changes nothing in the project.
    expect(api.saves(VILLAGE_ID)).toEqual([])

    await editor.click([3, 1])
    await choose('Reset behavior', 'Never (destroyed only once)')
    await editor.wait(AUTOSAVE_DELAY + 100)
    expect(api.storedMap(VILLAGE_ID).objects.map(({ properties }) => [properties.dialogue, properties.resetOverride])).toEqual([['missing', undefined], ['never', 'never'], ['group', undefined]])

    // The tileset is saved on its own.
    contactReactions.resetBehavior = 'on_respawn'
    api.data.tilesets.find(({ id }) => id === PROPS_ID)!.groups![0].metadata!.tileOverrides = { 1: { contactReactions } }
    await reload()
    expect(await shown()).toEqual(['On respawn', 'own: Never (destroyed only once)', 'On respawn'])

    await editor.click([3, 1])
    await choose('Reset behavior', 'Use tile default')
    expect(await shown()).toEqual(['On respawn', 'On respawn', 'On respawn'])
    await editor.wait(AUTOSAVE_DELAY + 100)
    await reload()
    expect(await shown()).toEqual(['On respawn', 'On respawn', 'On respawn'])
  })

  it('are gone when the object is deselected or erased', async () => {
    const { editor, hasField } = await setup('Objects')
    await editor.click(CRATE)
    expect(hasField('Type')).toBe(true)
    await editor.click(EMPTY)
    expect(hasField('Type')).toBe(false)
    expect(editor.hasText('No object selected')).toBe(true)

    await editor.click(CRATE)
    await editor.selectTool('Eraser')
    await editor.click(CRATE)
    expect(hasField('Type')).toBe(false)
  })
})

describe('event settings', () => {
  const savedProperties = ({ api, editor }: Awaited<ReturnType<typeof setup>>) => async () => {
    await editor.wait(1000)
    return api.requests<{ properties: Record<string, unknown> }>(UPDATE_EVENT).at(-1)?.properties
  }

  async function openEvent(properties: Record<string, unknown>, items = ITEMS) {
    const app = await setup('Events', [makeEvent(500, 2, 2, { type: 'trigger', properties })], items)
    await app.editor.click([2, 2])
    return { ...app, saved: savedProperties(app) }
  }

  it('start with a small key that is used up', async () => {
    const { choose, chosen, editor, saved } = await openEvent({ note: 'kept' })
    expect(chosen('Interaction')).toBe('None')
    await choose('Interaction', 'Item')
    expect(await saved()).toEqual({ note: 'kept', interaction: { type: 'item', itemType: 'small_key', amount: 1, consume: true } })
    expect(editor.fieldValue('Count')).toBe('1')
  })

  it('have an amount or an ID, depending on the item', async () => {
    const { choose, editor, hasField, saved, toggleConsume } = await openEvent({ interaction: { type: 'item', itemType: 'rupee', amount: 5 } })
    expect(editor.fieldValue('Amount')).toBe('5')
    await editor.typeInto('Amount', '-3')
    await choose('Required item', 'Item')
    expect(hasField('Amount')).toBe(false)
    await choose('Item', 'Iron sword')
    await toggleConsume()
    await editor.typeInto('Fire trigger ID', 'gate')
    expect(await saved()).toEqual({ interaction: { type: 'item', itemType: 'equipment', amount: 1, itemId: 'sword', consume: false, triggerId: 'gate' } })
  })

  it('TESS-422: keep and mark an unknown item until another one is chosen', async () => {
    const required = (itemType: string, itemId: string) => ({ interaction: { type: 'item', itemType, itemId } })
    const unknown = await openEvent(required('equipment', 'gone'))
    expect([unknown.chosen('Item'), unknown.editor.hasText('This item does not exist in the project.')]).toEqual(['Missing: gone', true])
    await unknown.choose('Item', 'Bow')
    expect(await unknown.saved()).toEqual(required('equipment', 'bow'))
  })

  it('TESS-546: show a quest item as one, also with the ID of a project item', async () => {
    const { chosen, editor } = await openEvent({ interaction: { type: 'item', itemType: 'custom', itemId: 'sword' } })
    expect([chosen('Required item'), editor.fieldValue('Item ID')]).toEqual(['Quest item (counted)', 'sword'])
    expect(editor.hasText('requires: quest item')).toBe(true)
  })

  it('TESS-422: cannot need a project item without items', async () => {
    const { editor, isDisabled } = await openEvent({ interaction: { type: 'item', itemType: 'equipment' } }, [])
    expect([isDisabled('Item'), editor.hasText('Create items in Player → Configure player….')]).toEqual([true, true])
  })

  it('TESS-554: mark an item that was not chosen yet, but save it', async () => {
    const draft = { interaction: { type: 'item', itemType: 'equipment' } }
    const { choose, editor, saved } = await openEvent({ ...draft, note: 'kept' })
    expect(editor.hasText('Choose an item.')).toBe(true)
    await editor.typeInto('Fire trigger ID', 'gate')
    expect(await saved()).toEqual({ note: 'kept', interaction: { ...draft.interaction, triggerId: 'gate' } })
    await choose('Item', 'Bow')
    expect(editor.hasText('Choose an item.')).toBe(false)
  })

  it('TESS-422: have a free ID and a hint for a quest item', async () => {
    const { choose, editor, saved } = await openEvent({ interaction: { type: 'item', itemType: 'equipment', itemId: 'sword' } })
    await choose('Required item', 'Quest item (counted)')
    expect([editor.fieldValue('Item ID'), editor.hasText('Enter the ID of the quest item. Quest items are not shown in the inventory.')]).toEqual(['', true])
    await editor.typeInto('Item ID', 'gem')
    expect(editor.hasText('Quest items are not shown in the inventory.')).toBe(true)
    expect(await saved()).toEqual({ interaction: { type: 'item', itemType: 'custom', itemId: 'gem' } })
  })

  it('lose the interaction with "None", but keep the other properties', async () => {
    const { choose, hasField, saved } = await openEvent({ note: 'kept', interaction: { type: 'trigger', triggerId: 'gate' } })
    await choose('Interaction', 'None')
    expect(await saved()).toEqual({ note: 'kept' })
    expect(hasField('Fire trigger ID')).toBe(false)
  })

  it('TESS-425: decide when and how often the event runs, also after a reload', async () => {
    const interaction = { type: 'trigger', triggerId: 'gate' }
    const { api, choose, chosen, editor, hasField, saved, store, toggleConsume: toggleOnce } = await openEvent({ interaction })
    expect([chosen('Runs'), hasField('Reset behavior')]).toEqual(['Action key', false])
    await choose('Runs', 'When the player enters the tile')
    await toggleOnce()
    expect(chosen('Reset behavior')).toBe('Never')
    await choose('Reset behavior', 'On respawn')
    const properties = { interaction, activation: 'on_enter', oneTime: true, resetBehavior: 'on_respawn' }
    expect(await saved()).toEqual(properties)
    expect(api.data.events[0].properties).toEqual(properties)

    await editor.click(EMPTY)
    await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
    await editor.wait(1000)
    await editor.click([2, 2])
    expect([chosen('Runs'), chosen('Reset behavior')]).toEqual(['On entering', 'On respawn'])
  })

  it('TESS-425: have no activation without an interaction', async () => {
    const { hasField } = await openEvent({})
    expect([hasField('Runs'), hasField('Reset behavior')]).toEqual([false, false])
  })

  it.each(['warp', 'checkpoint'] as const)('TESS-542: have no interaction for a %s', async (type) => {
    const { editor, hasField } = await setup('Events', [makeEvent(500, 2, 2, { type, properties: { interaction: { type: 'trigger', triggerId: 'gate' } } })])
    await editor.click([2, 2])
    expect([hasField('Interaction'), hasField('Fire trigger ID'), editor.hasText('fires: gate')]).toEqual([false, false, false])
    // A warp runs only with a destination.
    expect(hasField('Runs')).toBe(type === 'checkpoint')
  })

  it('TESS-429: have the text of a message and when it is shown, also after a reload', async () => {
    const text = 'Beware of the slime!\n\n  <b>Turn back</b>, or bring a "sword" …'
    const app = await setup('Events', [makeEvent(500, 2, 2, { type: 'message', properties: { text: '' } })])
    const { api, choose, chosen, editor, hasField, store } = app
    await editor.click([2, 2])
    expect([editor.fieldValue('Text'), chosen('Runs'), hasField('Interaction')]).toEqual(['', 'Action key', false])
    await editor.typeInto('Text', text)
    await choose('Runs', 'When the player enters the tile')
    expect(await savedProperties(app)()).toEqual({ text, activation: 'on_enter' })
    expect(api.data.events[0].type).toBe('message')

    await editor.click(EMPTY)
    await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
    await editor.wait(1000)
    await editor.click([2, 2])
    expect([editor.fieldValue('Text'), chosen('Runs')]).toEqual([text, 'On entering'])
  })

  it('TESS-482: play an effect, change the music and go back to the usual music', async () => {
    const app = await setup('Events', [makeEvent(500, 2, 2, { type: 'sound', properties: { activation: 'on_enter', sound: { action: 'effect' } } })])
    const { choose, chosen, editor, hasField } = app
    const saved = savedProperties(app)
    await editor.click([2, 2])
    expect([chosen('Action'), chosen('Effect'), chosen('Runs'), hasField('Interaction')]).toEqual(['Play an effect', 'None', 'On entering', false])
    await choose('Effect', 'Bell')
    expect(await saved()).toEqual({ activation: 'on_enter', sound: { action: 'effect', clip: 'custom:bell' } })
    await choose('Action', 'Change the music')
    expect(chosen('Music')).toBe('None')
    await choose('Music', 'Storm')
    expect(await saved()).toEqual({ activation: 'on_enter', sound: { action: 'music', clip: 'custom:storm' } })
    await choose('Music', 'Off')
    expect(await saved()).toEqual({ activation: 'on_enter', sound: { action: 'music', clip: 'off' } })
    await choose('Action', 'Back to the usual music')
    expect([hasField('Music'), hasField('Effect')]).toEqual([false, false])
    expect(await saved()).toEqual({ activation: 'on_enter', sound: { action: 'restore' } })
  })

  it('TESS-427: wait for triggers that something else on the map sends', async () => {
    const trigger = (id: number, x: number, triggerId: string) => makeEvent(id, x, 2, { type: 'trigger', properties: { interaction: { type: 'trigger', triggerId } } })
    const app = await setup('Events', [trigger(500, 2, 'own'), trigger(501, 3, 'plate')])
    const { api, choose, chosen, editor, hasField } = app
    const saved = savedProperties(app)
    const interaction = { type: 'trigger', triggerId: 'own' }
    await editor.click([2, 2])
    expect(hasField('Trigger IDs')).toBe(false)
    await choose('Runs', 'When it receives a trigger')
    expect(chosen('Trigger IDs')).toBe('plate')
    expect(await saved()).toEqual({ interaction, activation: 'on_trigger', listener: { triggerId: 'plate' } })

    await editor.click([3, 2])
    await editor.typeInto('Fire trigger ID', 'lever')
    await editor.click([2, 2])
    expect(editor.hasText('Trigger no longer exists')).toBe(true)
    await choose('Trigger IDs', 'lever')
    expect(await saved()).toEqual({ interaction, activation: 'on_trigger', listener: { triggerId: 'plate', furtherTriggerIds: ['lever'] } })

    await choose('Runs', 'With the action key')
    expect(await saved()).toEqual({ interaction, activation: 'on_interact' })
    expect(api.data.events).toHaveLength(2)
  })

  it('belong to the selected event', async () => {
    const trigger = (id: number, x: number, triggerId: string) => makeEvent(id, x, 2, { type: 'trigger', properties: { interaction: { type: 'trigger', triggerId } } })
    const { editor } = await setup('Events', [trigger(500, 2, 'a'), trigger(501, 3, 'b')])
    await editor.click([2, 2])
    await editor.typeInto('Fire trigger ID', 'changed')
    await editor.click([3, 2])
    expect(editor.fieldValue('Fire trigger ID')).toBe('b')
    await editor.click([2, 2])
    expect(editor.fieldValue('Fire trigger ID')).toBe('changed')
  })
})
