import { phaseAfter, sourcePhases, STANDARD_PHASE_ID, type StoryPhase } from './story'

type EventProperties = Record<string, unknown>

/** The phase from which an event advances the story. Null if none is stored. */
export function storySource({ fromPhase }: EventProperties): string | null {
  return typeof fromPhase === 'string' && fromPhase ? fromPhase : null
}

/** For a new event: the phase chosen in the editor (null for the built-in one), or the last one that another one follows. */
export function newStorySource(phases: StoryPhase[], phaseId: string | null): string | null {
  const chosen = phaseId ?? STANDARD_PHASE_ID
  return phaseAfter(phases, chosen) ? chosen : sourcePhases(phases).at(-1)?.id ?? null
}

/** Why the event can never advance the story, or null. */
export function storySourceProblem(properties: EventProperties, phases: StoryPhase[]): string | null {
  const source = storySource(properties)
  if (source && phaseAfter(phases, source)) return null
  if (phases.length === 0) return 'The story has no named phase to go on to.'
  return source && phases.at(-1)?.id === source ? 'No phase follows the chosen one.' : 'Choose the phase from which the story goes on.'
}
