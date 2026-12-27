const BOX = { x: 4, y: 92, width: 152, height: 48 }
const PADDING = 6
const LINES_PER_PAGE = 3
const LINE_HEIGHT = 10
const TEXT_FONT = '8px monospace'

/** The text of an object that talks or of a message event, over the game. A long text has several pages. */
export class DialogueBox {
  private readonly ctx: CanvasRenderingContext2D
  /** The pages that are left, with their lines. The first one is visible. */
  private pages: string[][] = []

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx
  }

  get isOpen(): boolean {
    return this.pages.length > 0
  }

  /** Does nothing for a text without visible characters. While the box is open, the text follows after the others. */
  open(text: string): void {
    this.ctx.font = TEXT_FONT
    const lines = text.trim() ? wrapText(text.trim(), BOX.width - 2 * PADDING, (line) => this.ctx.measureText(line).width) : []
    for (let start = 0; start < lines.length; start += LINES_PER_PAGE) this.pages.push(lines.slice(start, start + LINES_PER_PAGE))
  }

  /** Shows the next page, or closes the box after the last one. */
  next(): void {
    this.pages.shift()
  }

  render(): void {
    if (!this.isOpen) return
    const { ctx } = this
    ctx.fillStyle = 'rgba(13,17,23,0.94)'
    ctx.fillRect(BOX.x, BOX.y, BOX.width, BOX.height)
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'
    ctx.strokeRect(BOX.x + 0.5, BOX.y + 0.5, BOX.width - 1, BOX.height - 1)

    ctx.font = TEXT_FONT
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#d6dee8'
    this.pages[0].forEach((line, index) => ctx.fillText(line, BOX.x + PADDING, BOX.y + PADDING + index * LINE_HEIGHT))

    ctx.font = '7px monospace'
    ctx.textAlign = 'right'
    ctx.fillStyle = 'rgba(255,255,255,0.5)'
    ctx.fillText(this.pages.length > 1 ? 'K next' : 'K close', BOX.x + BOX.width - PADDING, BOX.y + BOX.height - 11)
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
