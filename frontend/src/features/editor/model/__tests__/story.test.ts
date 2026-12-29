import { describe, expect, it } from 'vitest'
import { newPhaseName, phaseNameProblem } from '../story'

const phases = (...names: string[]) => names.map((name, index) => ({ id: String(index), name }))

describe('phaseNameProblem', () => {
  it('accepts different names', () => {
    expect(phaseNameProblem(phases('Search', 'Homecoming'), '1')).toBeNull()
  })

  it.each([
    [['  '], 'Enter a name.'],
    [[' STANDARD '], '“Standard” is the built-in phase.'],
    [['Search', ' search'], 'Another phase has this name.'],
  ])('rejects %j', (names, problem) => {
    expect(phaseNameProblem(phases(...names), '0')).toBe(problem)
  })
})

it('proposes a free name', () => {
  expect(newPhaseName([])).toBe('Phase 2')
  expect(newPhaseName(phases('Phase 2'))).toBe('Phase 3')
  expect(newPhaseName(phases('phase 4', 'Search'))).toBe('Phase 5')
})
