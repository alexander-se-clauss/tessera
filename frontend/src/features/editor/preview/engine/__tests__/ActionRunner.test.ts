import { expect, it, vi } from 'vitest'
import type { ResolvedAction } from '../../../model/itemActions'
import { ActionRunner } from '../ActionRunner'

const action = (...durations: number[]): ResolvedAction => ({
  spriteActionId: 's', facing: 'up',
  behavior: { type: 'directional_contact', contactTag: 'blade', damage: 1, contactAreas: {} },
  steps: durations.map((duration, index) => ({ id: String(index), duration, body: null, held: null, contactArea: null })),
})

function start(...durations: number[]) {
  const runner = new ActionRunner()
  const passed: string[] = []
  const onStep = (step: { id: string }) => { passed.push(step.id) }
  runner.start(action(...durations))
  return { runner, passed, advance: (ms: number) => { runner.update(ms / 1000, onStep) } }
}

it('changes the step exactly at its duration and ends after the last one', () => {
  const { runner, advance } = start(80, 120)
  advance(79)
  expect(runner.step?.id).toBe('0')
  advance(1)
  expect(runner.step?.id).toBe('1')
  advance(119)
  expect(runner.isRunning).toBe(true)
  advance(1)
  expect([runner.isRunning, runner.step, runner.action]).toEqual([false, null, null])
})

it('ends at the same time with uneven frames', () => {
  const { runner, advance } = start(50, 50)
  for (let frame = 0; frame < 6; frame += 1) advance(100 / 6)
  expect(runner.isRunning).toBe(false)
})

it('reports every step of a long frame once', () => {
  const { runner, passed, advance } = start(10, 10, 10)
  advance(100)
  expect([passed, runner.isRunning]).toEqual([['0', '1', '2'], false])
})

it('ignores a second start, and can start again afterwards', () => {
  const { runner, advance } = start(50)
  const first = runner.action
  expect(runner.start(action(50))).toBe(false)
  expect(runner.action).toBe(first)
  advance(50)
  expect(runner.start(action(50))).toBe(true)
})

it('reports nothing more after it was cancelled in a step', () => {
  const runner = new ActionRunner()
  const onStep = vi.fn((step: { id: string }) => { if (step.id === '1') runner.cancel() })
  runner.start(action(10, 10, 10))
  runner.update(1, onStep)
  expect(onStep.mock.calls.map(([{ id }]) => id)).toEqual(['0', '1'])
  expect(runner.isRunning).toBe(false)
})

it('returns the time that is left after the end', () => {
  const { runner } = start(50, 50)
  expect(runner.update(0.06)).toBe(0)
  expect(runner.update(0.06)).toBeCloseTo(0.02)
  expect(runner.update(0.06)).toBe(0.06)
})
