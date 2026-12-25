// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { useNumberField } from '../useNumberField'

/** An input that uses the hook and keeps the applied value like the dialog. */
async function renderField(initial: number, range: { min: number; max?: number }) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.body.appendChild(document.createElement('div'))
  const root = createRoot(container)
  const applied: number[] = []
  let value = initial
  let step: (change: number) => void

  function Field({ current }: { current: number }) {
    const field = useNumberField({ value: current, ...range, onChange: (next) => { value = next; applied.push(next) } })
    // Hands the function to the test.
    step = field.step
    return createElement('input', field.inputProps)
  }

  const run = async (action: () => void) => {
    await act(async () => action())
    await act(async () => root.render(createElement(Field, { current: value })))
  }
  onTestFinished(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })
  await run(() => {})
  const input = container.querySelector('input')!
  return {
    applied,
    text: () => input.value,
    type: (text: string) => run(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }),
    leave: () => run(() => { input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) }),
    step: (change: number) => run(() => step(change)),
  }
}

it('applies valid numbers while typing and can be empty in between', async () => {
  const field = await renderField(16, { min: 1 })
  await field.type('')
  expect(field.text()).toBe('')
  await field.type('3')
  await field.type('32')
  await field.leave()
  expect(field.text()).toBe('32')
  expect(field.applied).toEqual([3, 32])
})

it.each([
  ['', '16'],
  ['0', '1'],
  ['-4', '1'],
  ['20.7', '20'],
  ['300', '256'],
])('corrects "%s" to %s when it loses focus, but not before', async (typed, corrected) => {
  const field = await renderField(16, { min: 1, max: 256 })
  await field.type(typed)
  expect(field.text()).toBe(typed)
  expect(field.applied).toEqual([])
  await field.leave()
  expect(field.text()).toBe(corrected)
})

it('steps inside the range and drops the typed text', async () => {
  const field = await renderField(14, { min: -15, max: 15 })
  await field.type('')
  await field.step(1)
  expect(field.text()).toBe('15')
  await field.step(1)
  expect(field.text()).toBe('15')
  expect(field.applied).toEqual([15])
})
