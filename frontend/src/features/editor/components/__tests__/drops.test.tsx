// @vitest-environment happy-dom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { stubCanvas } from '../../__tests__/harness/canvasStub'
import { inputWithCaption, required } from '../../__tests__/harness/elements'
import { type DropChances, NO_DROPS } from '../../model/drops'
import { DropFields } from '../DropFields'
import { PlacementDrops } from '../PlacementDrops'

const ODDS: DropChances = { heart: 25, rupee1: 6, rupee5: 3, rupee10: 1 }
type Content = { value: DropChances | null; onChange: (value: DropChances | null) => void }

async function render(initial: DropChances | null, Editor: (props: Content) => React.ReactNode) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  stubCanvas()
  const onChange = vi.fn()
  function Host() {
    const [value, setValue] = useState(initial)
    return <Editor value={value} onChange={(next) => { onChange(next); setValue(next) }} />
  }
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<Host />))
  onTestFinished(async () => {
    await act(async () => root.unmount())
    document.body.replaceChildren()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  return {
    host,
    onChange,
    async enter(label: string, value: string) {
      const input = inputWithCaption(host, label)
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
    },
    nothing: () => host.querySelector('output')?.textContent,
    async choose(option: string) {
      await act(async () => { required(host.querySelector('[role="combobox"]'), 'select').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
      await act(async () => required([...document.querySelectorAll<HTMLElement>('[role="option"]')].find(({ textContent }) => textContent === option), option).click())
    },
  }
}

const Fields = ({ value, onChange }: Content) => <DropFields value={value ?? NO_DROPS} onChange={onChange} />
const Placement = ({ value, onChange }: Content) => <PlacementDrops defaults={ODDS} source="the tile" own={value} onChange={onChange} />

it.each([['Heart (%)', 'heart'], ['1 rupee (%)', 'rupee1'], ['5 rupees (%)', 'rupee5'], ['10 rupees (%)', 'rupee10']])('TESS-514: %s can be guaranteed on its own', async (label, kind) => {
  const { enter, onChange, nothing } = await render(NO_DROPS, Fields)
  await enter(label, '100')
  expect(onChange).toHaveBeenLastCalledWith({ ...NO_DROPS, [kind]: 100 })
  expect(nothing()).toBe('0%')
})

it('TESS-514: takes at most what the other chances leave, and only whole percentages', async () => {
  const { host, enter, onChange, nothing } = await render(ODDS, Fields)
  expect(nothing()).toBe('65%')
  for (const value of ['91', '-1', '2.5', '']) {
    await enter('Heart (%)', value)
    expect(inputWithCaption(host, 'Heart (%)').getAttribute('aria-invalid')).toBe('true')
  }
  expect(host.textContent).toContain('0 to 90')
  expect(onChange).not.toHaveBeenCalled()
  await enter('Heart (%)', '90')
  expect(onChange).toHaveBeenCalledExactlyOnceWith({ ...ODDS, heart: 90 })
  expect(nothing()).toBe('0%')
})

it('TESS-514: a placement starts its own chances with the inherited ones, and can inherit again', async () => {
  const { host, choose, enter, onChange } = await render(null, Placement)
  expect(document.body.textContent).not.toContain('From the tile:')
  const help = required(host.querySelector<HTMLButtonElement>('[aria-label="About inherited drops"]'), 'drop help')
  await act(async () => help.click())
  expect(document.body.textContent).toContain('From the tile: Heart 25%, 1 rupee 6%, 5 rupees 3%, 10 rupees 1%, nothing 65%')
  expect(onChange).not.toHaveBeenCalled()
  await act(async () => { document.querySelector('[role="dialog"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  await choose('Custom')
  expect(host.contains(help)).toBe(false)
  expect(onChange).toHaveBeenLastCalledWith(ODDS)
  await choose('No drops')
  expect(onChange).toHaveBeenLastCalledWith(NO_DROPS)
  expect(host.querySelector('input[type="number"]')).toBeNull()

  // Custom chances stay open while all are 0.
  await choose('Custom')
  expect(onChange).toHaveBeenLastCalledWith(NO_DROPS)
  await enter('5 rupees (%)', '7')
  await enter('5 rupees (%)', '0')
  await enter('5 rupees (%)', '100')
  expect(onChange).toHaveBeenLastCalledWith({ ...NO_DROPS, rupee5: 100 })
  await choose('Inherit')
  expect(onChange).toHaveBeenLastCalledWith(null)
})
