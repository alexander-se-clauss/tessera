import type { ItemMenu } from '../../ItemMenu'
import type { PlayerState } from '../../PlayerState'

export type Box = { left: number; top: number; right: number; bottom: number }
type Renderer = new (ctx: CanvasRenderingContext2D, state: PlayerState, mapGroupId: number | null, itemMenu?: ItemMenu) => { render: () => void }

/** Renders a panel and returns the area of every text, frame, rectangle and line. A monospace character is 0.6 of the font size wide. */
export function panelLayout(Panel: Renderer, state: PlayerState, itemMenu?: ItemMenu) {
  const texts: Array<Box & { text: string }> = []
  const rects: Array<Box & { color: string }> = []
  const frames: Box[] = []
  const lines: number[] = []
  const fontSize = () => parseInt(ctx.font, 10)
  const measureText = (text: string) => ({ width: text.length * fontSize() * 0.6 })
  const box = (x: number, y: number, width: number, height: number): Box => ({ left: x, top: y, right: x + width, bottom: y + height })
  const ctx = {
    font: '10px monospace', textAlign: 'left', textBaseline: 'top', fillStyle: '', strokeStyle: '',
    measureText,
    fillText: (text: string, x: number, y: number) => {
      const { width } = measureText(text)
      const left = ctx.textAlign === 'center' ? x - width / 2 : ctx.textAlign === 'right' ? x - width : x
      texts.push({ text, ...box(left, ctx.textBaseline === 'middle' ? y - fontSize() / 2 : y, width, fontSize()) })
    },
    drawImage: () => {},
    fillRect: (x: number, y: number, width: number, height: number) => { rects.push({ color: ctx.fillStyle, ...box(x, y, width, height) }) },
    strokeRect: (x: number, y: number, width: number, height: number) => { frames.push(box(x - 0.5, y - 0.5, width + 1, height + 1)) },
    beginPath: () => {},
    moveTo: (_x: number, y: number) => { lines.push(y) },
    lineTo: () => {},
    stroke: () => {},
  }
  new Panel(ctx as unknown as CanvasRenderingContext2D, state, 1, itemMenu).render()
  return { texts, rects, frames, lines }
}

export function overlaps(a: Box, b: Box) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
}

export function isInside(inner: Box, outer: Box) {
  return inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom
}
