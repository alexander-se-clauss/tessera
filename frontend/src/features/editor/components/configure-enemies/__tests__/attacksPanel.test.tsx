// @vitest-environment happy-dom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { stubCanvas } from '../../../__tests__/harness/canvasStub'
import { required } from '../../../__tests__/harness/elements'
import { makeFrame, makeSprite, makeState } from '../../../__tests__/harness/spriteDialog'
import type { SpriteAction, SpriteActionStep } from '../../../model/spriteActions'
import type { AttackAction, EnemyAttack } from '../../../model/types'
import { toSpriteOptions } from '../../actor-settings/spriteOptions'
import { type AttackSelection, AttacksPanel } from '../AttacksPanel'

const step = (id: string): SpriteActionStep => ({ id, duration: 100, body: null, held: null })
const BITE: SpriteAction = { id: 'bite', name: 'Bite', sequences: { down: { steps: [step('d1')] }, right: { steps: [step('r1'), step('r2')] }, left: { mirrorOf: 'right' } } }
const strike = (contactAreas: AttackAction['contactAreas'] = { r2: { x: 16, y: 2, width: 10, height: 12 } }, spriteActionId = 'bite'): AttackAction => ({ type: 'action', spriteActionId, damage: 1, contactAreas })
const attack = (id: string, ...sequence: EnemyAttack['sequence']): EnemyAttack => ({ id, name: id, range: 1, cooldown: 0, sequence })

async function render(initial: EnemyAttack[], { noticesPlayer = true, actions = [BITE] } = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  stubCanvas()
  const sprite = toSpriteOptions([makeSprite(30, 'Slime', [makeState('idle', [makeFrame(0, 0)])], { actions })])[0]
  const onShowSenses = vi.fn()
  const onEditSprite = vi.fn()
  let current = initial
  function Harness() {
    const [attacks, setAttacks] = useState(initial)
    const [selection, setSelection] = useState<AttackSelection>({ attackId: null, entryIndex: 0 })
    return (
      <AttacksPanel
        attacks={attacks} selection={selection} sprite={sprite} sprites={[sprite]} collisionBox={{ width: 12, height: 10, offsetX: 2, offsetY: 6 }} noticesPlayer={noticesPlayer}
        brokenLink={null} groups={() => ({ isOpen: true, onToggle: vi.fn() })} onSelect={setSelection}
        onChange={(next) => { current = next; setAttacks(next) }} onShowSenses={onShowSenses} onEditSprite={onEditSprite}
      />
    )
  }
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  await act(async () => root.render(<Harness />))
  const button = (name: string) => [...host.querySelectorAll('button')].find((candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent) === name)
  return {
    onShowSenses, onEditSprite,
    attacks: () => current,
    has: (text: string) => host.textContent.includes(text),
    button,
    click: (name: string) => act(async () => required(button(name), `button "${name}"`).click()),
    area: () => host.querySelector('[aria-label^="Contact area:"]'),
    pressed: () => [...host.querySelectorAll('button[aria-pressed="true"]')].map((element) => element.getAttribute('aria-label') ?? element.textContent),
  }
}

describe('hints', () => {
  const NEVER_HITS = 'This attack never hits.'
  const NOT_NOTICED = 'The enemy does not notice the player, so it never attacks.'

  it('are not shown for a complete attack', async () => {
    const panel = await render([attack('Snap', strike())])
    expect([panel.has(NEVER_HITS), panel.has(NOT_NOTICED)]).toEqual([false, false])
  })

  it('tell that an attack never hits, until a step has an area', async () => {
    const panel = await render([attack('Snap', strike({}))])
    expect(panel.has(NEVER_HITS)).toBe(true)
    await panel.click('Add contact area')
    expect(panel.has(NEVER_HITS)).toBe(false)
  })

  it('lead to the senses if the enemy does not notice the player', async () => {
    const panel = await render([attack('Snap', strike())], { noticesPlayer: false })
    expect(panel.has(NOT_NOTICED)).toBe(true)
    await panel.click('Show senses')
    expect(panel.onShowSenses).toHaveBeenCalledOnce()
  })

  it('say nothing about the senses without an attack', async () => {
    expect((await render([], { noticesPlayer: false })).has(NOT_NOTICED)).toBe(false)
  })

  it('lead to the sprite if it has no actions', async () => {
    const panel = await render([], { actions: [] })
    expect(panel.has('Slime has no actions. Add one to the sprite first, then use it in an attack.')).toBe(true)
    expect(panel.button('New attack')?.disabled).toBe(true)
    await panel.click('Edit sprite')
    expect(panel.onEditSprite).toHaveBeenCalledOnce()
  })

  it('tell in which direction the attack does not start', async () => {
    const panel = await render([attack('Snap', strike())])
    await panel.click('Up')
    expect(panel.has('This animation has no steps for “Up”, so the attack does not start in this direction.')).toBe(true)
    expect(panel.button('Play sequence')?.disabled).toBe(true)
  })
})

it('shows the areas of a mirrored side, but changes them only on the other one', async () => {
  const panel = await render([attack('Snap', strike())])
  await panel.click('Left')
  await panel.click('Step 2')
  expect(panel.area()?.getAttribute('aria-label')).toBe('Contact area: 10×12 px at -10, 2')
  expect(panel.area()?.getAttribute('role')).toBe('img')
  expect(panel.button('Remove area')).toBeUndefined()

  await panel.click('Edit right')
  await panel.click('Step 2')
  expect(panel.area()?.getAttribute('role')).toBe('button')
  await panel.click('Remove area')
  expect(panel.attacks()[0].sequence).toEqual([strike({})])
})

it('marks the broken entry and its attack', async () => {
  const panel = await render([attack('Fine', strike()), attack('Snap', strike(), strike({}, 'gone'))])
  expect(panel.button('Fine')).toBeDefined()
  await panel.click('SnapNeeds a repair')
  expect(panel.button('Entry 1: Bite')?.textContent).toBe('')
  expect(panel.button('Entry 2: Missing animation')?.textContent).toBe('Needs a repair')
  await panel.click('Entry 2: Missing animation')
  expect(panel.has('The chosen animation does not exist on Slime. Choose another one.')).toBe(true)
})

it('plays the whole sequence with its pause, and keeps the selected entry', async () => {
  vi.useFakeTimers()
  onTestFinished(() => { vi.useRealTimers() })
  const panel = await render([attack('Snap', strike(), { type: 'pause', duration: 300 }, strike({}))])
  await panel.click('Right')
  /** In small parts, because each step starts the timer of the next one only after it is rendered. */
  const wait = async (ms: number) => {
    for (let passed = 0; passed < ms; passed += 10) await act(async () => { await vi.advanceTimersByTimeAsync(10) })
  }
  const played = () => panel.pressed().find((name) => name?.startsWith('Entry'))
  await panel.click('Play sequence')
  await wait(110)
  expect(played()).toBe('Entry 1: Bite')
  expect(panel.area()).not.toBeNull()
  await wait(100)
  expect(played()).toBe('Entry 2: Pause')
  expect(panel.area()).toBeNull()
  expect(panel.has('Damage')).toBe(true)
  expect(panel.button('Attack options')).toBeDefined()
  await wait(300)
  expect(played()).toBe('Entry 3: Bite')
  await wait(200)
  expect(played()).toBe('Entry 1: Bite')

  await wait(200)
  await panel.click('Pause sequence')
  expect(played()).toBe('Entry 1: Bite')
})

it('changes the order of attacks and entries, and keeps the moved one selected', async () => {
  const pause = { type: 'pause' as const, duration: 300 }
  const panel = await render([attack('First', strike()), attack('Second', strike({}), pause)])
  await panel.click('Second')
  await panel.click('Move attack up')
  expect(panel.attacks().map(({ id }) => id)).toEqual(['Second', 'First'])
  await panel.click('Entry 2: Pause')
  await panel.click('Move entry back')
  expect(panel.attacks()[0].sequence).toEqual([pause, strike({})])
  expect(panel.pressed()).toEqual(expect.arrayContaining(['Second', 'Entry 1: Pause']))
  expect(panel.button('Delete entry')?.disabled).toBe(false)
  await panel.click('Entry 2: Bite')
  expect(panel.button('Delete entry')?.disabled).toBe(true)
})
