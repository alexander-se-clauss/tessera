import { type DialogNode, playableDialog } from '../model/dialog'
import type { MapEvent } from '../model/types'
import { tileText } from './warpTexts'

const MAX_LENGTH = 40

/** How a step is called in lists: its number and the beginning of its text. */
export function stepTitle({ text }: DialogNode, index: number): string {
  return `${index + 1}. ${shorten(text) || 'Empty step'}`
}

/** How a message is called in lists: the beginning of what it says first, and its place. */
export const messageLabel = (event: MapEvent) => `${shorten(messageText(event)) || 'Empty message'} (${tileText(event)})`

/** The first text that the player sees. */
export function messageText({ properties }: MapEvent): string {
  const dialog = playableDialog(properties)
  const text = dialog ? dialog.nodes.find(({ id }) => id === dialog.entryId)?.text : properties.text
  return typeof text === 'string' ? text : ''
}

function shorten(text: string): string {
  const line = text.trim().replace(/\s+/g, ' ')
  return line.length > MAX_LENGTH ? `${line.slice(0, MAX_LENGTH - 1).trimEnd()}…` : line
}
