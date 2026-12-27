import { expect, it } from 'vitest'
import { DialogueBox, wrapText } from '../DialogueBox'
import { DialogueSession } from '../DialogueSession'
import type { Dialog } from '../../../model/dialog'
import type { PlayerState } from '../PlayerState'
import { isInside, overlaps, panelLayout } from './harness/panelLayout'

const VIEWPORT = { left: 0, top: 16, right: 160, bottom: 144 }
const LONG = 'Welcome to the dungeon. Beware of the moving blocks, and take the key from the chest before you try the door.'

it.each<[string, string[]]>([
  ['one two three', ['one two', 'three']],
  ['one\n\ntwo', ['one', '', 'two']],
  ['a verylongword b', ['a', 'verylong', 'word b']],
  ['  many   spaces ', ['many', 'spaces']],
])('wraps %j', (text, expected) => {
  expect(wrapText(text, 8, (line) => line.length)).toEqual(expected)
})

const QUESTION: Dialog = {
  entryId: 'a',
  nodes: [{ id: 'a', text: 'Hi', choices: ['x'.repeat(40), LONG, ...Array.from({ length: 18 }, (_, index) => `Answer ${index}`)].map((label) => ({ id: label, label })) }],
}

it.each<[string, string | Dialog, string[]]>([
  ['one page', 'Hello', []], ['the first page', LONG, []], ['a later page', LONG, ['k']],
  ['a long word as an answer', QUESTION, ['k']], ['a long answer', QUESTION, ['k', 's', 's']], ['the last answer', QUESTION, ['k', ...Array<string>(30).fill('s')]],
])('keeps %s readable within the box', (_name, content, keys) => {
  const { texts, frames: [box] } = panelLayout(class {
    private readonly box: DialogueBox
    private readonly session: DialogueSession
    constructor(ctx: CanvasRenderingContext2D) {
      this.box = new DialogueBox(ctx)
      this.session = new DialogueSession(this.box, { attempt: () => true, give: () => {} })
      this.session.open(content)
      this.session.press(keys)
    }
    render() { this.box.render(this.session.view) }
  }, {} as PlayerState)
  expect(isInside(box, VIEWPORT)).toBe(true)
  expect(texts.length).toBeGreaterThan(1)
  texts.forEach((item, index) => {
    expect(isInside(item, box), item.text).toBe(true)
    for (const other of texts.slice(index + 1)) expect(overlaps(item, other), `${item.text} / ${other.text}`).toBe(false)
  })
})

it('TESS-470 preserves line breaks, page boundaries and overflow in the narrower answer column', () => {
  const box = new DialogueBox({ measureText: (line: string) => ({ width: line.length * 5 }) } as CanvasRenderingContext2D)
  const session = new DialogueSession(box, { attempt: () => true, give: () => {} })
  const line = 'é'.repeat(28)
  session.open({
    entryId: 'a',
    nodes: [{ id: 'a', text: `${line}!\n\nFin.`, choices: [{ id: 'x', label: 'x'.repeat(79) }] }],
  })
  expect(session.view).toMatchObject({ lines: [line, '!', ''] })
  session.press(['k'])
  expect(session.view).toMatchObject({ lines: ['Fin.'], isLast: false })
  session.press(['k'])
  expect(session.view).toMatchObject({ lines: Array(3).fill({ text: 'x'.repeat(26), isSelected: true }) })
  session.press(['s'])
  expect(session.view?.lines[2]).toMatchObject({ text: 'x', isSelected: true })
})
