/** A named point in the story. Everything refers to its ID, which stays the same when it is renamed. */
export type StoryPhase = { id: string; name: string }

export type Story = {
  /** Sent back unchanged when saving, so that the server recognizes outdated data. */
  revision: number
  /** In the order of the story. The first one follows the built-in phase, which is not stored. */
  phases: StoryPhase[]
}

export const emptyStory: Story = { revision: 0, phases: [] }

/** The built-in first phase, which every project has. */
export const STANDARD_PHASE_NAME = 'Standard'
/** Refers to it where a phase has to be chosen. All others have a UUID. */
export const STANDARD_PHASE_ID = 'standard'
/** The same limits as in `StoryValidation` of the backend. */
export const STORY_LIMITS = { name: 60, phases: 50 }

/** The phase after the one with this ID, or null if none follows or it does not exist. */
export function phaseAfter(phases: StoryPhase[], id: string): StoryPhase | null {
  const index = id === STANDARD_PHASE_ID ? 0 : phases.findIndex((phase) => phase.id === id) + 1
  return index === 0 && id !== STANDARD_PHASE_ID ? null : phases[index] ?? null
}

/** The phases from which the story can advance: all that another one follows. */
export function sourcePhases(phases: StoryPhase[]): StoryPhase[] {
  return [{ id: STANDARD_PHASE_ID, name: STANDARD_PHASE_NAME }, ...phases].slice(0, -1)
}

/** Says what is wrong with the name of a phase, or null. Names are unique without regard to case. */
export function phaseNameProblem(phases: StoryPhase[], id: string): string | null {
  const nameOf = (phase: StoryPhase) => phase.name.trim().toLowerCase()
  const phase = phases.find((candidate) => candidate.id === id)
  if (!phase) return null
  if (!phase.name.trim()) return 'Enter a name.'
  if (nameOf(phase) === STANDARD_PHASE_NAME.toLowerCase()) return `“${STANDARD_PHASE_NAME}” is the built-in phase.`
  return phases.some((other) => other.id !== id && nameOf(other) === nameOf(phase)) ? 'Another phase has this name.' : null
}

/** A free name for the next phase. Its number includes the built-in one. */
export function newPhaseName(phases: StoryPhase[]): string {
  const names = new Set(phases.map(({ name }) => name.trim().toLowerCase()))
  let number = phases.length + 2
  while (names.has(`phase ${number}`)) number += 1
  return `Phase ${number}`
}
