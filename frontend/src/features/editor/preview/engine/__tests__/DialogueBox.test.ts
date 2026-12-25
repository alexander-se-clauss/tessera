import { expect, it } from 'vitest'
import { DialogueBox, wrapText } from '../DialogueBox'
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

it.each([['one page', 'Hello', 0], ['the first page', LONG, 0], ['a later page', LONG, 1]])('keeps %s readable within the box', (_name, text, page) => {
  const { texts, frames: [box] } = panelLayout(class {
    private readonly dialogue: DialogueBox
    constructor(ctx: CanvasRenderingContext2D) {
      this.dialogue = new DialogueBox(ctx)
      this.dialogue.open(text)
      for (let index = 0; index < page; index += 1) this.dialogue.next()
    }
    render() { this.dialogue.render() }
  }, {} as PlayerState)
  expect(isInside(box, VIEWPORT)).toBe(true)
  expect(texts.length).toBeGreaterThan(1)
  texts.forEach((item, index) => {
    expect(isInside(item, box), item.text).toBe(true)
    for (const other of texts.slice(index + 1)) expect(overlaps(item, other), `${item.text} / ${other.text}`).toBe(false)
  })
})
