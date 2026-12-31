// @vitest-environment happy-dom
import { act, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { stubCanvas } from '../../../__tests__/harness/canvasStub'
import { inputWithCaption, required } from '../../../__tests__/harness/elements'
import { makeFrame, makeSprite, makeState } from '../../../__tests__/harness/spriteDialog'
import type { SpriteState } from '../../../model/sprite'
import { NO_DROPS } from '../../../model/drops'
import { toSpriteOptions } from '../../actor-settings/spriteOptions'
import type { EnemyForm } from '../enemyDraft'
import { EnemyInspectorPanel } from '../EnemyInspectorPanel'
import { EnemyList } from '../EnemyList'
import { EnemyPreviewPanel } from '../EnemyPreviewPanel'

const BOX = { width: 12, height: 10, offsetX: 2, offsetY: 6 }
const FORM: EnemyForm = { name: 'Slime', spriteId: 30, moveSpeed: '2', collisionWidth: '12', collisionHeight: '10', collisionOffsetX: '2', collisionOffsetY: '6', movement: 'wander', wanderRadius: 3, patrolAxis: 'horizontal', patrolDistance: 3, touchDamage: 1, hitPoints: 1, immuneTags: [], sounds: {}, noticesPlayer: false, range: 4, giveUpRange: 6, needsClearView: true, reaction: 'follow', followSpeed: 2.5, attacks: [], drops: NO_DROPS }

async function render(element: ReactElement) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const canvas = stubCanvas()
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  await act(async () => root.render(element))
  const button = (name: string) => required(
    [...host.querySelectorAll('button')].find((candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent) === name), `button "${name}"`,
  )
  return {
    host,
    button,
    click: (name: string) => act(async () => button(name).click()),
    hint: () => host.querySelector('[role="status"]')?.textContent ?? null,
    shownFrame: () => canvas.drawnOn(host.querySelector('canvas')!).map(({ source: [x, y], isMirrored, isUpsideDown }) => `${x},${y}${isMirrored ? ' mirrored' : ''}${isUpsideDown ? ' upside down' : ''}`).join(),
  }
}

describe('list', () => {
  const rows = [
    { key: '1', name: 'Slime', frame: null, isUnsaved: false },
    { key: '2', name: 'Bat', frame: null, isUnsaved: true },
  ]

  it('marks the selected and the unsaved enemy and reports a click', async () => {
    const onSelect = vi.fn()
    const list = await render(<EnemyList rows={rows} selectedKey="2" onSelect={onSelect} onCreate={vi.fn()} />)
    expect(list.button('Bat').getAttribute('aria-pressed')).toBe('true')
    expect(list.button('Bat').querySelector('[aria-label="Not saved"]')).not.toBeNull()
    expect(list.button('Slime').getAttribute('aria-pressed')).toBe('false')
    expect(list.button('Slime').querySelector('[aria-label="Not saved"]')).toBeNull()

    await list.click('Slime')
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('1')
  })

  it('says that there are no enemies and creates one', async () => {
    const onCreate = vi.fn()
    const list = await render(<EnemyList rows={[]} selectedKey={null} onSelect={vi.fn()} onCreate={onCreate} />)
    expect(list.host.textContent).toContain('This project has no enemies.')
    await list.click('New enemy')
    expect(onCreate).toHaveBeenCalledOnce()
  })
})

describe('settings', () => {
  it('shows which values of the collision box are invalid', async () => {
    const groups = (id: string) => ({ isOpen: id === 'collision', onToggle: vi.fn() })
    const { host } = await render(
      <EnemyInspectorPanel project={{ id: 1, sounds: {} }} sprites={[]} contactTags={[]} form={{ ...FORM, collisionWidth: '0', collisionOffsetY: '' }} groups={groups} onChange={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} />,
    )
    const invalid = ['Width (px)', 'Height (px)', 'Offset X (px)', 'Offset Y (px)'].filter((label) => inputWithCaption(host, label).getAttribute('aria-invalid') === 'true')
    expect(invalid).toEqual(['Width (px)', 'Offset Y (px)'])
    expect(host.textContent).toContain('Whole number, 1 to 256')
  })
})

describe('preview', () => {
  const right = makeState('walk_right', [makeFrame(16, 0), makeFrame(32, 0)])
  const all: SpriteState[] = [
    makeState('walk_up', [makeFrame(0, 0)]), makeState('walk_down', [makeFrame(0, 16)]), right,
    { ...makeState('walk_left', []), mirrorOf: right.id },
  ]
  const preview = (states: SpriteState[], onEditSprite = vi.fn()) => (
    <EnemyPreviewPanel sprites={[]} sprite={toSpriteOptions([makeSprite(30, 'Slime', states)])[0]} collisionBox={BOX} onResizeBox={vi.fn()} onEditSprite={onEditSprite} />
  )

  it('shows each direction as in the game, also a mirrored one', async () => {
    const { shownFrame, click, hint } = await render(preview(all))
    expect(shownFrame()).toBe('0,16')
    await click('Up')
    expect(shownFrame()).toBe('0,0')
    await click('Right')
    expect(shownFrame()).toBe('16,0')
    await click('Left')
    expect(shownFrame()).toBe('16,0 mirrored')
    expect(hint()).toBeNull()
  })

  it('TESS-417: shows up as down upside down', async () => {
    const down = makeState('walk_down', [makeFrame(0, 16)])
    const { shownFrame, click } = await render(preview([down, { ...makeState('walk_up', []), mirrorOf: down.id }]))
    expect(shownFrame()).toBe('0,16')
    await click('Up')
    expect(shownFrame()).toBe('0,16 upside down')
  })

  it('plays the frames for their duration and pauses', async () => {
    vi.useFakeTimers()
    onTestFinished(() => { vi.useRealTimers() })
    const { shownFrame, click } = await render(preview(all))
    await click('Right')
    await click('Play preview')
    await act(async () => { await vi.advanceTimersByTimeAsync(160) })
    expect(shownFrame()).toBe('32,0')
    await act(async () => { await vi.advanceTimersByTimeAsync(150) })
    expect(shownFrame()).toBe('16,0')
    await click('Pause preview')
    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    expect(shownFrame()).toBe('16,0')
  })

  it('names the directions without a walk animation and leads to the sprite', async () => {
    const onEditSprite = vi.fn()
    const { hint, click } = await render(preview([right], onEditSprite))
    expect(hint()).toBe('The sprite has no walk animation for: Up, Down, Left.')
    await click('Edit sprite')
    expect(onEditSprite).toHaveBeenCalledOnce()
  })

  it('says it once if no direction has one', async () => {
    const { hint } = await render(preview([makeState('idle', [makeFrame(0, 0)])]))
    expect(hint()).toBe('The sprite has no walk animations.')
  })
})
