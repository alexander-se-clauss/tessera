// @vitest-environment happy-dom
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Dialog } from '../../model/dialog'
import { DialogPaths } from '../DialogPathList'

/** Both answers lead to the same step, which goes back to the start. */
const DIALOG: Dialog = {
  entryId: 'ask',
  nodes: [
    { id: 'ask', text: 'Tea?', choices: [{ id: 'yes', label: 'Yes', nextId: 'pour' }, { id: 'no', label: 'No', nextId: 'pour' }, { id: 'later', label: 'Later' }, { id: 'odd', label: 'Odd', nextId: 'gone' }] },
    { id: 'pour', text: 'Here.', nextId: 'ask' },
    { id: 'lost', text: 'Nobody says this.' },
  ],
}

let host: HTMLElement
let root: Root
const onSelect = vi.fn()

function Paths() {
  const [selected, setSelected] = useState('ask')
  return (
    <DialogPaths
      dialog={DIALOG} selected={selected} problems={[{ nodeId: 'pour', message: 'Wrong' } as never]} projectItems={{ items: [], sprites: [] }}
      onSelect={(id) => { onSelect(id); setSelected(id) }}
    />
  )
}

beforeEach(async () => {
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => { root.render(<Paths />) })
})
afterEach(async () => {
  await act(async () => { root.unmount() })
  host.remove()
  onSelect.mockReset()
})

/** Without the mark of a problem. */
const name = (button: Element) => button.getAttribute('aria-label') ?? [...button.children].filter((child) => !isMark(child)).map(({ textContent }) => textContent).join('')
const isMark = (element: Element) => element.matches('[role="img"]') || element.querySelector('[role="img"]') !== null
const buttons = () => [...host.querySelectorAll('button')]
const names = () => buttons().map(name)
const click = (text: string) => act(async () => {
  buttons().find((button) => name(button) === text)!.click()
  await new Promise((resolve) => requestAnimationFrame(resolve))
})
const pressed = () => buttons().filter((button) => button.getAttribute('aria-pressed') === 'true').map(name)

it('shows a step once, and references to it wherever a path meets it again', () => {
  expect(names()).toEqual([
    'Collapse 1. Tea?', '1. Tea?Start',
    'Collapse 2. Here.', '2. Here.', 'Back to 1. Tea?',
    'Go to 2. Here.',
    'Collapse 3. Nobody says this.', '3. Nobody says this.',
  ])
  expect(host.textContent).toMatch(/↳ Later → End.*↳ Odd → Missing step.*Unreachable steps.*3\. Nobody/)
})

it('folds and unfolds the steps below without selecting anything', async () => {
  await click('Collapse 1. Tea?')
  expect(names()).toEqual(['Expand 1. Tea?', '1. Tea?Start', 'Collapse 3. Nobody says this.', '3. Nobody says this.'])
  expect(buttons()[0].getAttribute('aria-expanded')).toBe('false')
  await click('Expand 1. Tea?')
  expect([names().length, buttons()[0].getAttribute('aria-expanded')]).toEqual([8, 'true'])
  expect(onSelect).not.toHaveBeenCalled()
})

it('selects a step without folding it', async () => {
  await click('2. Here.')
  expect(onSelect.mock.calls).toEqual([['pour']])
  expect([pressed(), names().length]).toEqual([['2. Here.'], 8])
})

it.each([
  ['Go to 2. Here.', 'pour', '2. Here.'],
  ['Back to 1. Tea?', 'ask', '1. Tea?Start'],
])('%s selects the step itself and moves the focus there', async (reference, id, step) => {
  await click('3. Nobody says this.')
  await click(reference)
  expect(onSelect).toHaveBeenLastCalledWith(id)
  expect([pressed(), name(document.activeElement!)]).toEqual([[step], step])
})

it('marks a step with a problem, and the references to it', () => {
  expect(buttons().filter((button) => [...button.children].some(isMark)).map(name)).toEqual(['2. Here.', 'Go to 2. Here.'])
})

it('a reference is not a selectable step', () => {
  expect(buttons().filter((button) => button.hasAttribute('aria-pressed')).map(name)).toEqual(['1. Tea?Start', '2. Here.', '3. Nobody says this.'])
})
