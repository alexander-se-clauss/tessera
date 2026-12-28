import { expect, it } from 'vitest'
import { conditionText, rewardText } from '../itemTexts'

it('TESS-473 names the rewards with their amounts', () => {
  const rewards = [
    { itemType: 'rupee', amount: 5 }, { itemType: 'equipment', itemId: 'bow', amount: 1 }, { itemType: 'equipment', itemId: 'gone', amount: 1 },
    { itemType: 'custom', itemId: 'herb', amount: 2 }, { itemType: 'custom', amount: 1 },
  ]
  expect(rewardText(rewards, [{ id: 'bow', name: 'Bow', icon: null, actionSetId: null }])).toBe('Receives 5 × Rupee, Bow, missing item, 2 × herb, quest item')
})

it('TESS-474 names what the player must have and gives, also in the fields of older dialogs', () => {
  expect(conditionText({ requests: [{ itemType: 'small_key', amount: 1, action: 'check' }, { itemType: 'custom', itemId: 'herb', amount: 3, action: 'handover' }] }, []))
    .toBe('Must have Small key · Gives 3 × herb')
  expect(conditionText({ cost: 5, requires: { minRupees: 9, checkpointId: 7 } }, [])).toBe('Must have 9 × Rupee, a checkpoint · Gives 5 × Rupee')
  expect(conditionText({ requires: { checkpointId: 7 } }, [])).toBe('Must have a checkpoint')
})
