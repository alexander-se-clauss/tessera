import { expect, it } from 'vitest'
import { StoryProgress } from '../StoryProgress'

const PHASES = [{ id: 'search', name: 'Search' }, { id: 'homecoming', name: 'Homecoming' }, { id: 'feast', name: 'Feast' }]

it('stays in the built-in phase without named ones', () => {
  const story = new StoryProgress([])
  expect(story.advanceFrom(null)).toBe(false)
  expect(story.phaseId).toBeNull()
})

it('goes to a single named phase once', () => {
  const story = new StoryProgress(PHASES.slice(0, 1))
  expect([story.advanceFrom(null), story.advanceFrom(null), story.advanceFrom('search')]).toEqual([true, false, false])
  expect(story.phaseId).toBe('search')
})

it('goes through all phases one by one', () => {
  const story = new StoryProgress(PHASES)
  const visited = PHASES.map(() => {
    story.advanceFrom(story.phaseId)
    return story.phaseId
  })
  expect(visited).toEqual(['search', 'homecoming', 'feast'])
  expect(story.advanceFrom('feast')).toBe(false)
})

it('ignores missing, unknown, earlier and later phases', () => {
  const story = new StoryProgress(PHASES)
  story.advanceFrom(null)
  for (const id of [undefined, 'deleted', null, 'homecoming', 'feast']) expect(story.advanceFrom(id)).toBe(false)
  expect(story.phaseId).toBe('search')
})
