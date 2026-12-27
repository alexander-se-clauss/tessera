import { warpDestination, type WarpDestination } from '../../model/warp'
import { type EventActivation, eventActivation, eventResetBehavior, eventTriggerIds, isOneTimeEvent } from '../../model/eventActivation'
import type { ItemRequirement, MapEvent } from '../../model/types'
import type { ResetMoment } from './objectReset'
import { readStringProperty } from './readProperty'
import { ReceivedTriggers } from './ReceivedTriggers'
import type { TriggerChain } from './stateRuns'

type Cell = { x: number; y: number }

type EventEffects = {
  victory: (message: string) => void
  checkpoint: (cell: Cell) => void
  /** Shows a text to the player. */
  say: (text: string) => void
  warp: (target: WarpDestination) => Promise<boolean>
  /** Whether the player has the amount of the item. Uses it up if `consume` is set. */
  useItem: (requirement: ItemRequirement, amount: number) => boolean
  send: (triggerId: string, chain: TriggerChain) => void
}

/** Decides when the events of a map run. Every activation goes through `run`, which also knows the used one-time events. */
export class EventActivations {
  private ended = false
  private readonly effects: EventEffects
  /** One-time events that have succeeded, by ID. */
  private readonly used = new Set<number>()
  private readonly received = new ReceivedTriggers<MapEvent>()
  /** The event that the player stands on. It runs again only after the player has left it. */
  private enteredId: number | null = null

  constructor(effects: EventEffects) {
    this.effects = effects
  }

  /** For one press of the action key. */
  interact(events: MapEvent[], cell: Cell): void {
    const event = topmostEvent(events, cell, 'on_interact')
    if (event) this.run(event)
  }

  /** For the cell of the player, in every step. */
  stand(events: MapEvent[], cell: Cell): void {
    const event = topmostEvent(events, cell, 'on_enter')
    const isNew = event !== undefined && event.id !== this.enteredId
    this.enteredId = event?.id ?? null
    if (isNew) this.run(event)
  }

  /** Runs the events that waited only for this trigger, wherever the player is. */
  receive(triggerId: string, events: MapEvent[], chain: TriggerChain): void {
    for (const event of events) {
      if (this.received.receive(event, eventTriggerIds(event.properties), triggerId)) this.run(event, chain)
    }
  }

  /** A paired return portal must wait for the player to leave its tile. */
  arrive(events: MapEvent[], cell: Cell, respawning = false): void {
    const event = topmostEvent(events, cell, 'on_enter')
    const portal = event?.type === 'warp' && warpDestination(event.properties.destination)
    this.enteredId = portal || (respawning && event?.type === 'checkpoint') ? event.id : null
  }

  /** Lets the used events run again that reset at this moment. */
  reset(events: MapEvent[], moment: ResetMoment): void {
    for (const event of events) {
      if (eventResetBehavior(event.properties) !== moment) continue
      this.used.delete(event.id)
      this.received.forget(event)
    }
  }

  /** With a chain, the event runs because of a trigger. */
  private run(event: MapEvent, chain: TriggerChain = new Set()): void {
    const chainKey = `event:${event.id}`
    if (this.ended || this.used.has(event.id) || chain.has(chainKey)) return
    chain.add(chainKey)
    if (event.type === 'game_end') {
      this.ended = true
      this.effects.victory(readStringProperty(event.properties, 'victoryMessage')?.trim() || 'You won!')
      return
    }
    const target = event.type === 'warp' && warpDestination(event.properties.destination)
    if (target) {
      void this.effects.warp(target).then(success => {
        if (success && isOneTimeEvent(event.properties)) this.used.add(event.id)
      })
      return
    }
    if (this.perform(event, chain) && isOneTimeEvent(event.properties)) this.used.add(event.id)
  }

  /** Returns whether the action succeeded. Legacy interactions on checkpoint placements retain their original effect. */
  private perform({ type, x, y, properties }: MapEvent, chain: TriggerChain): boolean {
    if (type === 'checkpoint' && !properties.interaction) {
      this.effects.checkpoint({ x, y })
      return true
    }
    if (type === 'message') {
      const text = readStringProperty(properties, 'text')
      if (!text?.trim()) return false
      this.effects.say(text)
      return true
    }
    const interaction = properties.interaction as Record<string, unknown> | null | undefined
    if (interaction?.type !== 'item' && interaction?.type !== 'trigger') return false

    if (interaction.type === 'item') {
      const requirement = {
        item: typeof interaction.itemType === 'string' ? interaction.itemType : '',
        itemId: readStringProperty(interaction, 'itemId') ?? undefined,
        consume: interaction.consume !== false,
      }
      if (!this.effects.useItem(requirement, typeof interaction.amount === 'number' ? interaction.amount : 1)) return false
    }
    const triggerId = readStringProperty(interaction, 'triggerId') ?? readStringProperty(properties, 'firesTriggerId')
    if (triggerId) this.effects.send(triggerId, chain)
    // Without an ID, the event has still taken the item.
    return triggerId !== null || interaction.type === 'item'
  }
}

/** The last event of the list is on top. */
function topmostEvent(events: MapEvent[], cell: Cell, activation: EventActivation): MapEvent | undefined {
  return events.findLast(({ x, y, properties }) => x === cell.x && y === cell.y && eventActivation(properties) === activation)
}
