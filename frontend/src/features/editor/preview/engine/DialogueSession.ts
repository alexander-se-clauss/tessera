import type { Dialog, DialogChoice, DialogNode } from '../../model/dialog'
import { CONTROLS } from './controls'

export const LINES_PER_PAGE = 3

/** Breaks texts into the lines that fit into the box. */
export type DialogueLayout = {
  textLines: (text: string) => string[]
  choiceLines: (label: string) => string[]
}

type ChoiceLine = { text: string; index: number; isFirst: boolean }

/** What is visible right now, at most `LINES_PER_PAGE` lines. */
export type DialogueView =
  | { type: 'text'; lines: string[]; isLast: boolean }
  | { type: 'choices'; lines: Array<{ text: string; isSelected: boolean; isFirst: boolean }>; position: number; count: number }

/**
 * The conversation while the game stands still: its pages, answers and branches. Dialogs that are opened meanwhile follow
 * one another, so the session ends only after the last one. It does not draw anything.
 */
export class DialogueSession {
  private readonly layout: DialogueLayout
  /** Checks and pays for a choice. Returns whether it succeeds. */
  private readonly attempt: (choice: DialogChoice) => boolean
  /** The first one is visible. */
  private readonly queue: Dialog[] = []
  private node: DialogNode | null = null
  /** The pages of the node that are left. Without one, its choices are visible. */
  private pages: string[][] = []
  private choiceLines: ChoiceLine[] = []
  private selected = 0
  /** The first visible line of the choices. */
  private top = 0

  constructor(layout: DialogueLayout, attempt: (choice: DialogChoice) => boolean) {
    this.layout = layout
    this.attempt = attempt
  }

  get isOpen(): boolean {
    return this.node !== null
  }

  get view(): DialogueView | null {
    if (!this.node) return null
    if (this.pages.length > 0) {
      const isLast = this.pages.length === 1 && !this.node.choices?.length && this.node.nextId == null && this.queue.length === 1
      return { type: 'text', lines: this.pages[0], isLast }
    }
    const lines = this.choiceLines.slice(this.top, this.top + LINES_PER_PAGE)
      .map(({ text, index, isFirst }) => ({ text, isFirst, isSelected: index === this.selected }))
    return { type: 'choices', lines, position: this.selected + 1, count: this.node.choices!.length }
  }

  /** Does nothing for a text without visible characters. While the session is open, the dialog follows after the others. */
  open(content: string | Dialog): void {
    if (typeof content === 'string' && !content.trim()) return
    this.queue.push(typeof content === 'string' ? { entryId: '', nodes: [{ id: '', text: content }] } : content)
    if (!this.node) this.start()
  }

  /** One key after the other. Returns the keys that have moved the selection. */
  press(keys: string[]): string[] {
    return keys.filter((key) => {
      if (key === CONTROLS.interact) this.confirm()
      const step = key === CONTROLS.move.up || key === CONTROLS.menuMove.up ? -1 : key === CONTROLS.move.down || key === CONTROLS.menuMove.down ? 1 : null
      if (step === null || !this.isChoosing) return false
      this.move(step)
      return true
    })
  }

  private get isChoosing(): boolean {
    return this.node !== null && this.pages.length === 0
  }

  /** Shows the next page, or takes the selected choice. */
  private confirm(): void {
    const { node } = this
    if (!node) return
    if (this.isChoosing) {
      const choice = node.choices![this.selected]
      return this.follow(this.attempt(choice) ? choice.nextId : choice.failureId)
    }
    this.pages.shift()
    if (this.pages.length === 0 && !node.choices?.length) this.follow(node.nextId)
  }

  private start(): void {
    this.follow(this.queue[0]?.entryId)
  }

  /** Without a target, the next dialog of the queue starts. */
  private follow(id: string | null | undefined): void {
    const node = id == null ? undefined : this.queue[0]?.nodes.find((candidate) => candidate.id === id)
    this.node = node ?? null
    if (!node) {
      this.queue.shift()
      if (this.queue.length > 0) this.start()
      return
    }
    const lines = this.layout.textLines(node.text.trim())
    this.pages = Array.from({ length: Math.ceil(lines.length / LINES_PER_PAGE) }, (_, page) => lines.slice(page * LINES_PER_PAGE, (page + 1) * LINES_PER_PAGE))
    this.choiceLines = (node.choices ?? []).flatMap(({ label }, index) => (
      this.layout.choiceLines(label.trim()).map((text, line) => ({ text, index, isFirst: line === 0 }))
    ))
    this.selected = 0
    this.top = 0
  }

  /** Selects the next choice, but first scrolls through a choice that is higher than the box. */
  private move(step: -1 | 1): void {
    const { first, last } = this.linesOf(this.selected)
    const lastTop = last - LINES_PER_PAGE + 1
    if (step === 1 && this.top < lastTop) {
      this.top = Math.min(this.top + LINES_PER_PAGE, lastTop)
      return
    }
    if (step === -1 && this.top > first) {
      this.top = Math.max(this.top - LINES_PER_PAGE, first)
      return
    }
    const next = this.selected + step
    if (next < 0 || next >= this.node!.choices!.length) return
    this.selected = next
    const lines = this.linesOf(next)
    const isHigher = lines.last - lines.first >= LINES_PER_PAGE
    if (step === 1) this.top = isHigher ? lines.first : Math.max(this.top, lines.last - LINES_PER_PAGE + 1)
    else this.top = isHigher ? lines.last - LINES_PER_PAGE + 1 : Math.min(this.top, lines.first)
  }

  private linesOf(choice: number) {
    return {
      first: this.choiceLines.findIndex(({ index }) => index === choice),
      last: this.choiceLines.findLastIndex(({ index }) => index === choice),
    }
  }
}
