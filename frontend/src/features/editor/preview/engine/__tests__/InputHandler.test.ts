import { expect, it, onTestFinished, vi } from 'vitest'
import { InputHandler } from '../InputHandler'
import { createEngine } from './harness/createEngine'

function setup() {
  const input = new InputHandler()
  onTestFinished(() => input.destroy())
  const key = (type: string, name: string, repeat = false) => { window.dispatchEvent(new KeyboardEvent(type, { key: name, repeat })) }
  return { input, key, blur: () => { window.dispatchEvent(new Event('blur')) } }
}

it('releases all keys when the window loses the focus', () => {
  const { input, key, blur } = setup()
  key('keydown', 'd')
  key('keydown', 'k')
  key('keydown', 'Backspace')
  expect(input.isDown('d')).toBe(true)
  blur()
  expect([input.isDown('d'), input.isActionJustPressed(), input.isMenuPressed()]).toEqual([false, false, false])
})

it('needs a new press after the focus returns, even if the key is still held', () => {
  const { input, key, blur } = setup()
  key('keydown', 'd')
  blur()
  window.dispatchEvent(new Event('focus'))
  key('keydown', 'd', true)
  expect(input.isDown('d')).toBe(false)
  key('keyup', 'd')
  key('keydown', 'd')
  expect(input.isDown('d')).toBe(true)
})

it('removes every listener', () => {
  const add = vi.spyOn(window, 'addEventListener')
  const remove = vi.spyOn(window, 'removeEventListener')
  onTestFinished(() => { add.mockRestore(); remove.mockRestore() })
  const { input, key } = setup()
  input.destroy()
  expect(add.mock.calls.map(([type]) => type)).toEqual(['keydown', 'keyup', 'blur'])
  expect(remove.mock.calls).toEqual(add.mock.calls)
  key('keydown', 'd')
  expect(input.isDown('d')).toBe(false)
})

it('stops the player', () => {
  const { player, press, advance } = createEngine()
  press('d')
  advance(0.1)
  const x = player.pixelX
  expect(x).toBeGreaterThan(0)
  window.dispatchEvent(new Event('blur'))
  advance(0.1)
  expect(player.pixelX).toBe(x)
})

it('leaves Enter to a focused button, and takes it everywhere else', () => {
  const { input } = setup()
  const button = document.createElement('button')
  const canvas = document.createElement('canvas')
  document.body.append(button, canvas)
  onTestFinished(() => { button.remove(); canvas.remove() })
  const enterOn = (target: HTMLElement) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    return input.takePressed()
  }
  expect([enterOn(button), enterOn(canvas)]).toEqual([[], ['enter']])
})
