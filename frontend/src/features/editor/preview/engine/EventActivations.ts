import { playableDialog, type Dialog } from '../../model/dialog'
import { eventsInCell, warpDestination, type WarpDestination } from '../../model/warp'
import { eventActivation, eventResetBehavior, eventTriggerIds, isOneTimeEvent } from '../../model/eventActivation'
import { soundAction, type SoundAction } from '../../model/soundEvent'
import { storySource } from '../../model/storyEvent'
import type { ItemRequirement, MapEvent } from '../../model/types'
import type { ResetMoment } from './objectReset'
import { readStringProperty } from './readProperty'
import { ReceivedTriggers } from './ReceivedTriggers'
import type { TriggerChain } from './stateRuns'

/** In a chain that has already advanced the story. */
const STORY_STEP = 'story'

type Cell = { x: number; y: number }

type EventEffects = {
  victory: (message: string) => void
  checkpoint: (event: Cell & { id: number }) => void
  /** Shows a text or a dialog to the player. */
  say: (content: string | Dialog) => void
  warp: (target: WarpDestination) => Promise<boolean>
  /** Goes to the next phase if the story is in this one. Returns whether it did. */
  advanceStory: (fromPhase: string) => boolean
  playSound: (action: SoundAction) => void
  /** Whether the player has the amount of the item. Uses it up if `consume` is set. */
  useItem: (requirement: ItemRequirement, amount: number) => boolean
  send: (triggerId: string, chain: TriggerChain) => void
  /** Whether a return trip has to wait, for example for a text. */
  isBusy: () => boolean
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
  /** The same for the return route of a bidirectional warp, which can share the cell with a placed event. */
  private enteredReturnId: number | null = null
  /** A return route that follows the placed event of its cell. */
  private pendingReturn: MapEvent | null = null

  constructor(effects: EventEffects) {
    this.effects = effects
  }

  /** For one press of the action key. */
  interact(events: MapEvent[], cell: Cell): void {
    this.runInOrder(eventsInCell(events, cell, 'on_interact'))
  }

  /** For one press of the action key on an NPC that says this message. */
  talk(message: MapEvent): void {
    this.run(message)
  }

  /** For the cell of the player, in every step. */
  stand(events: MapEvent[], cell: Cell): void {
    const { placed, back } = eventsInCell(events, cell, 'on_enter')
    this.continueReturn(events, back)
    const isNew = placed !== undefined && placed.id !== this.enteredId
    const isNewReturn = back !== undefined && back.id !== this.enteredReturnId
    this.enteredId = placed?.id ?? null
    this.enteredReturnId = back?.id ?? null
    this.runInOrder({ placed: isNew ? placed : undefined, back: isNewReturn ? back : undefined })
  }

  /** For a player who is put on a cell. The return route there runs only after the player has left it. */
  holdReturn(events: MapEvent[], cell: Cell): void {
    this.enteredReturnId = eventsInCell(events, cell, 'on_enter').back?.id ?? null
    this.pendingReturn = null
  }

  /** Runs the events that waited only for this trigger, wherever the player is. */
  receive(triggerId: string, events: MapEvent[], chain: TriggerChain): void {
    for (const event of events) {
      if (this.received.receive(event, eventTriggerIds(event.properties), triggerId)) this.run(event, chain)
    }
  }

  /** For the defeat of the last enemy on the map. */
  allDefeated(events: MapEvent[]): void {
    for (const event of events) if (eventActivation(event.properties) === 'on_all_defeated') this.run(event)
  }

  /** A paired return portal must wait for the player to leave its tile. */
  arrive(events: MapEvent[], cell: Cell, respawning = false): void {
    this.holdReturn(events, cell)
    const event = eventsInCell(events, cell, 'on_enter').placed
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

  private runInOrder({ placed, back }: { placed?: MapEvent; back?: MapEvent }): void {
    if (placed) this.run(placed)
    if (placed && back) this.pendingReturn = back
    else if (back) this.run(back)
  }

  /** Drops the return trip if the player has left the map or the cell in the meantime. */
  private continueReturn(events: MapEvent[], entered: MapEvent | undefined): void {
    const back = this.pendingReturn
    if (!back || this.effects.isBusy()) return
    this.pendingReturn = null
    const isHere = eventActivation(back.properties) === 'on_enter' ? entered === back : events.includes(back)
    if (isHere) this.run(back)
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
    if (event.type === 'advance_story') {
      const source = storySource(event.properties)
      // Otherwise, one signal for two milestones could skip a phase.
      if (source && !chain.has(STORY_STEP) && this.effects.advanceStory(source)) chain.add(STORY_STEP)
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
  private perform({ id, type, x, y, properties }: MapEvent, chain: TriggerChain): boolean {
    if (type === 'checkpoint' && !properties.interaction) {
      this.effects.checkpoint({ id, x, y })
      return true
    }
    if (type === 'message') {
      const dialog = playableDialog(properties)
      if (dialog) {
        this.effects.say(dialog)
        return true
      }
      const text = readStringProperty(properties, 'text')
      if (!text?.trim()) return false
      this.effects.say(text)
      return true
    }
    if (type === 'sound') {
      const action = soundAction(properties)
      if (action) this.effects.playSound(action)
      return action !== null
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
