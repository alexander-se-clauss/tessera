// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import type { MapEvent } from '../model/types'
import { makeEvent, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor } from './harness/renderEditor'

const CRATE = [3, 1] as const
const TABLE = [0, 3] as const
const EMPTY = [2, 0] as const
const UPDATE_EVENT = 'PUT /api/events/500'

async function setup(tab: 'Objects' | 'Events', events: MapEvent[] = []) {
  const app = await renderEditor({ data: (data) => { data.events = events } })
  const { editor } = app
  await editor.selectTab(tab)
  await editor.selectTool('Select')

  const select = (label: string) => {
    const caption = [...document.querySelectorAll('label')].find((element) => element.textContent === label)
    return caption!.parentElement!.querySelector('[role="combobox"]')!
  }
  return {
    ...app,
    chosen: (label: string) => select(label).textContent,
    async choose(label: string, option: string) {
      await act(async () => { select(label).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })) })
      const entry = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((element) => element.textContent === option)
      await act(async () => { entry!.click() })
      // The menu closes with an animation.
      await editor.wait(500)
    },
    toggleConsume: () => act(async () => { document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click() }),
    hasField: (label: string) => [...document.querySelectorAll('label')].some((element) => element.textContent === label),
  }
}

describe('object settings', () => {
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
    expect(objects.map(({ id, properties }) => [id, properties.interaction?.triggerId])).toEqual([['crate-1', 'gate'], ['table-1', undefined]])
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

  async function openEvent(properties: Record<string, unknown>) {
    const app = await setup('Events', [makeEvent(500, 2, 2, { properties })])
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
    await choose('Required item', 'Equipment')
    expect(hasField('Amount')).toBe(false)
    await editor.typeInto('Item ID', 'sword')
    await toggleConsume()
    await editor.typeInto('Fire trigger ID', 'gate')
    expect(await saved()).toEqual({ interaction: { type: 'item', itemType: 'equipment', amount: 1, itemId: 'sword', consume: false, triggerId: 'gate' } })
  })

  it('lose the interaction with "None", but keep the other properties', async () => {
    const { choose, hasField, saved } = await openEvent({ note: 'kept', interaction: { type: 'trigger', triggerId: 'gate' } })
    await choose('Interaction', 'None')
    expect(await saved()).toEqual({ note: 'kept' })
    expect(hasField('Fire trigger ID')).toBe(false)
  })

  it('belong to the selected event', async () => {
    const trigger = (id: number, x: number, triggerId: string) => makeEvent(id, x, 2, { properties: { interaction: { type: 'trigger', triggerId } } })
    const { editor } = await setup('Events', [trigger(500, 2, 'a'), trigger(501, 3, 'b')])
    await editor.click([2, 2])
    await editor.typeInto('Fire trigger ID', 'changed')
    await editor.click([3, 2])
    expect(editor.fieldValue('Fire trigger ID')).toBe('b')
    await editor.click([2, 2])
    expect(editor.fieldValue('Fire trigger ID')).toBe('changed')
  })
})
