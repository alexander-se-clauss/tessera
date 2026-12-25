import { expect, it } from 'vitest'
import { makeObject } from '../../../__tests__/harness/fixtures'
import { ContactCues } from '../ContactCues'

function draw(cues: ContactCues) {
  const pixels: string[] = []
  const ctx = { fillStyle: '', fillRect(x: number, y: number) { pixels.push(`${ctx.fillStyle} ${x},${y}`) } }
  cues.draw(ctx as unknown as CanvasRenderingContext2D, { x: 10.4, y: 0 })
  return pixels
}

it('shows different pictures for a hit and for something that blocks, for a short time', () => {
  const [hit, blocked] = (['hit', 'blocked'] as const).map((kind) => {
    const cues = new ContactCues()
    cues.add(kind, { x: 50.4, y: 20 })
    const first = draw(cues)
    cues.update(0.1)
    expect(draw(cues)).not.toEqual(first)
    cues.update(0.1)
    expect(draw(cues)).toEqual([])
    return first
  })
  expect(hit).toContain('#fff3b0 40,20')
  expect(hit.map((pixel) => pixel.split(' ')[1])).not.toEqual(blocked.map((pixel) => pixel.split(' ')[1]))
  expect(hit[0].split(' ')[0]).not.toBe(blocked[0].split(' ')[0])
})

it('lets an object blink and then shows it again', () => {
  const cues = new ContactCues()
  const [dummy, other] = [makeObject('a', 't', 0, 0), makeObject('b', 't', 0, 0)]
  cues.flash(dummy)
  const seen = [0, 1, 2, 3, 4, 5].map(() => {
    const isHidden = cues.isHidden(dummy)
    cues.update(0.05)
    return isHidden
  })
  expect(seen).toContain(true)
  expect(seen.at(-1)).toBe(false)
  expect(cues.isHidden(other)).toBe(false)
})
