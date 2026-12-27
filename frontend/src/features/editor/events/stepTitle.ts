import type { DialogNode } from '../model/dialog'

const MAX_LENGTH = 40

/** How a step is called in lists: its number and the beginning of its text. */
export function stepTitle({ text }: DialogNode, index: number): string {
  const line = text.trim().replace(/\s+/g, ' ')
  return `${index + 1}. ${line ? (line.length > MAX_LENGTH ? `${line.slice(0, MAX_LENGTH - 1).trimEnd()}…` : line) : 'Empty step'}`
}
