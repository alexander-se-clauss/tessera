import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, vi } from 'vitest'
import { LABELS } from '../../__tests__/harness/elements'
import { makeObject, makeObjectType, makeTileset, PROPS_ID } from '../../__tests__/harness/fixtures'
import type { Item } from '../../model/equipment'
import type { MapEvent, MapObject, ObjectInstanceProperties, ObjectTypeConfig, PlacedEnemy, Tileset } from '../../model/types'
import { ObjectInstanceEditor } from '../ObjectInstanceEditor'

type Options = {
  /** Properties of the edited object. */
  properties?: Partial<ObjectInstanceProperties>
  config?: Partial<ObjectTypeConfig>
  /** Other objects on the map. */
  others?: MapObject[]
  /** Events on the map. */
  events?: MapEvent[]
  /** Enemies on the map. */
  enemies?: PlacedEnemy[]
  tilesets?: Tileset[]
  /** Items of the project. */
  items?: Item[]
}

const OBJECT_ID = 'edited'

export function makeEmitter(id: string, triggerId: string): MapObject {
  const object = makeObject(id, '100', 0, 0)
  return { ...object, properties: { ...object.properties, emitter: { triggerId, condition: 'on_touched' } } }
}

/** Shows the inspector for one object. Updates are applied to the object, as on the map. */
export async function renderObjectInspector({ properties, config, others = [], events = [], enemies = [], tilesets = [makeTileset(PROPS_ID, 'Props', 3)], items = [] }: Options = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const consoleError = vi.spyOn(console, 'error')
  // MUI warns about select values without an option, which are part of the pinned behavior.
  vi.spyOn(console, 'warn').mockImplementation(() => {})

  const type = makeObjectType('100', 'Crate', 0)
  const objectType = { ...type, config: { ...type.config, ...config } }
  const object = makeObject(OBJECT_ID, '100', 1, 2)
  const onEditTile = vi.fn()
  const onUpdate = vi.fn<(objectId: string, updates: Partial<MapObject>) => void>()

  function Host() {
    const [current, setCurrent] = useState<MapObject>({ ...object, properties: { ...object.properties, ...properties } })
    return createElement(ObjectInstanceEditor, {
      object: current,
      objectType,
      tilesets,
      mapObjects: [...others, current],
      mapEvents: events,
      mapEnemies: enemies,
      projectItems: { items, sprites: [] },
      hideHeader: true,
      onEditTile,
      onUpdate: (objectId, updates) => {
        onUpdate(objectId, updates)
        setCurrent((previous) => ({ ...previous, ...updates }))
      },
    })
  }

  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => root.render(createElement(Host)))

  onTestFinished(async () => {
    await act(async () => root.unmount())
    const errors = consoleError.mock.calls.map((call) => call.map(String).join(' '))
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    document.body.replaceChildren()
    expect(errors, 'console errors').toEqual([])
  })

  const dispatch = (target: Element, event: Event) => act(async () => { target.dispatchEvent(event) })
  const mouse = (target: Element, type: string) => dispatch(target, new MouseEvent(type, { bubbles: true, cancelable: true }))

  function required<T>(element: T | null | undefined, description: string): T {
    if (!element) throw new Error(`Not found: ${description}`)
    return element
  }

  const caption = (text: string) => [...container.querySelectorAll('p')].find((element) => element.textContent === text)

  /** Controls between a caption like "Sends trigger" and the next one. */
  function section(name: string) {
    let element: Element = required(caption(name), `section "${name}"`)
    while (element.parentElement!.parentElement!.parentElement !== container) element = element.parentElement!
    return element.parentElement!
  }

  const control = (name: string, label: string) => required(
    [...section(name).querySelectorAll(LABELS)].find((element) => element.textContent === label)?.parentElement,
    `"${label}" in "${name}"`,
  )
  const combobox = (name: string, label: string) => required(control(name, label).querySelector('[role="combobox"]'), `select "${label}"`)
  const input = (name: string, label: string) => required(control(name, label).querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea'), `field "${label}"`)
  const button = (name: string, text: string) => required(
    [...section(name).querySelectorAll('button')].find((element) => element.textContent === text),
    `button "${text}"`,
  )
  const switchIn = (name: string) => required(section(name).querySelector<HTMLInputElement>('input[type="checkbox"]'), `switch in "${name}"`)
  const openOptions = () => [...document.body.querySelectorAll('[role="option"]')]

  return {
    onUpdate,
    onEditTile,
    /** Properties sent by the last change. */
    updated(): ObjectInstanceProperties {
      const [objectId, updates] = required(onUpdate.mock.calls.at(-1), 'update')
      expect(objectId).toBe(OBJECT_ID)
      expect(Object.keys(updates)).toEqual(['properties'])
      return updates.properties!
    },
    hasSection: (name: string) => caption(name) !== undefined,
    hasText: (text: string) => caption(text) !== undefined,
    hasLabel: (text: string) => [...container.querySelectorAll(LABELS)].some((element) => element.textContent === text),
    /** Labels of the fields in a section. */
    fields: (name: string) => [...section(name).querySelectorAll(LABELS)].map((element) => element.textContent),
    value: (name: string, label: string) => input(name, label).value,
    isDisabled: (name: string, label: string) => input(name, label).disabled,
    isSwitchedOn: (name: string) => switchIn(name).checked,
    toggle: (name: string) => act(async () => { switchIn(name).click() }),
    click: (name: string, text: string) => act(async () => { button(name, text).click() }),
    isButtonDisabled: (name: string, text: string) => button(name, text).disabled,
    async type(name: string, label: string, value: string) {
      const target = input(name, label)
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(target), 'value')!.set!.call(target, value)
      await dispatch(target, new Event('input', { bubbles: true }))
    },
    /** Opens a select and returns its options. Disabled ones are in parentheses. */
    async options(name: string, label: string) {
      await mouse(combobox(name, label), 'mousedown')
      return openOptions().map((option) => option.getAttribute('aria-disabled') === 'true' ? `(${option.textContent})` : option.textContent)
    },
    async choose(name: string, label: string, option: string) {
      await mouse(combobox(name, label), 'mousedown')
      await mouse(required(openOptions().find((element) => element.textContent === option), `option "${option}"`), 'click')
    },
    section,
  }
}
