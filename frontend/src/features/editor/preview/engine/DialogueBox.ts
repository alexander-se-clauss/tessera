import type { DialogueLayout, DialogueView } from './DialogueSession'

const BOX = { x: 4, y: 92, width: 152, height: 48 }
const PADDING = 6
const LINE_HEIGHT = 10
/** Space for the mark of the selected answer. */
const CHOICE_INDENT = 8
const TEXT_FONT = '8px monospace'

/** Draws the visible part of a `DialogueSession` over the game, and breaks its texts into lines that fit. */
export class DialogueBox implements DialogueLayout {
  private readonly ctx: CanvasRenderingContext2D
  private readonly layer?: CanvasRenderingContext2D | null
  private visible = false

  constructor(ctx: CanvasRenderingContext2D, layer?: CanvasRenderingContext2D | null) {
    this.layer = layer
    this.ctx = ctx
  }

  textLines(text: string): string[] {
    return this.wrap(text, BOX.width - 2 * PADDING)
  }

  choiceLines(label: string): string[] {
    return this.wrap(label, BOX.width - 2 * PADDING - CHOICE_INDENT)
  }

  /** Keep logical font metrics across resizes. Rasterize only the glyphs at device resolution. */
  render(view: DialogueView | null, brightness = 1): void {
    const layer = this.layer
    if (layer && (view || this.visible)) {
      const canvas = layer.canvas
      const width = Math.round(canvas.clientWidth * window.devicePixelRatio)
      const height = Math.round(canvas.clientHeight * window.devicePixelRatio)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      layer.setTransform(width / 160, 0, 0, height / 144, 0, 0)
      layer.clearRect(0, 0, 160, 144)
      layer.filter = brightness === 1 ? 'none' : `brightness(${brightness})`
    }
    this.visible = !!view
    if (!view) return
    const { ctx } = this
    ctx.fillStyle = 'rgba(13,17,23,0.94)'
    ctx.fillRect(BOX.x, BOX.y, BOX.width, BOX.height)
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'
    ctx.strokeRect(BOX.x + 0.5, BOX.y + 0.5, BOX.width - 1, BOX.height - 1)

    this.drawText(view, layer ?? ctx)
  }

  private drawText(view: DialogueView, ctx: CanvasRenderingContext2D): void {
    ctx.font = TEXT_FONT
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    const left = BOX.x + PADDING
    const lineY = (index: number) => BOX.y + PADDING + index * LINE_HEIGHT
    if (view.type === 'text') {
      ctx.fillStyle = '#d6dee8'
      view.lines.forEach((line, index) => ctx.fillText(line, left, lineY(index)))
      this.renderHint(view.isLast ? 'K close' : 'K next')
      return
    }
    view.lines.forEach(({ text, isSelected, isFirst }, index) => {
      ctx.fillStyle = isSelected ? '#ffffff' : '#aebccd'
      if (isSelected && isFirst) ctx.fillText('>', left, lineY(index))
      ctx.fillText(text, left + CHOICE_INDENT, lineY(index))
    })
    this.renderHint('K choose', view.count > 1 ? `W/S ${view.position}/${view.count}` : '')
  }

  private renderHint(action: string, position = ''): void {
    const ctx = this.layer ?? this.ctx
    const y = BOX.y + BOX.height - 11
    ctx.font = '7px monospace'
    ctx.fillStyle = '#aebccd'
    if (position) ctx.fillText(position, BOX.x + PADDING, y)
    ctx.textAlign = 'right'
    ctx.fillText(action, BOX.x + BOX.width - PADDING, y)
  }

  private wrap(text: string, maxWidth: number): string[] {
    const ctx = this.layer ?? this.ctx
    ctx.font = TEXT_FONT
    return wrapText(text, maxWidth, (line) => ctx.measureText(line).width)
  }
}

/** Breaks a text into lines. Keeps its own line breaks, and splits only words that are wider than a line. */
export function wrapText(text: string, maxWidth: number, measure: (line: string) => number): string[] {
  return text.split(/\r?\n/).flatMap((paragraph) => {
    const lines: string[] = []
    let line = ''
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && measure(`${line} ${word}`) <= maxWidth) {
        line = `${line} ${word}`
        continue
      }
      if (line) lines.push(line)
      line = ''
      for (const character of word) {
        if (line && measure(line + character) > maxWidth) {
          lines.push(line)
          line = ''
        }
        line += character
      }
    }
    return [...lines, line]
  })
}
