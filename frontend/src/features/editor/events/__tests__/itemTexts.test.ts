import { expect, it } from 'vitest'
import { rewardText } from '../itemTexts'

it('TESS-473 names the rewards with their amounts', () => {
  const rewards = [
    { itemType: 'rupee', amount: 5 }, { itemType: 'equipment', itemId: 'bow', amount: 1 }, { itemType: 'equipment', itemId: 'gone', amount: 1 },
    { itemType: 'custom', itemId: 'herb', amount: 2 }, { itemType: 'custom', amount: 1 },
  ]
  expect(rewardText(rewards, [{ id: 'bow', name: 'Bow', icon: null, actionSetId: null }])).toBe('Receives 5 × Rupee, Bow, missing item, 2 × herb, quest item')
})
