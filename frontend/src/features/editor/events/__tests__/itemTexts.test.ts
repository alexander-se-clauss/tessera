import { expect, it } from 'vitest'
import { conditionText, rewardText, type TextPart } from '../itemTexts'

const plain = (parts: TextPart[]) => parts.map(({ text }) => text).join('')

it('TESS-473 names the rewards with their amounts', () => {
  const rewards = [
    { itemType: 'rupee', amount: 5 }, { itemType: 'equipment', itemId: 'bow', amount: 1 }, { itemType: 'equipment', itemId: 'gone', amount: 1 },
    { itemType: 'custom', itemId: 'herb', amount: 2 }, { itemType: 'custom', amount: 1 },
  ]
  expect(plain(rewardText(rewards, [{ id: 'bow', name: 'Bow', icon: null, actionSetId: null }]))).toBe('Receives 5 × Rupee, Bow, missing item, 2 × herb, quest item')
})

it('TESS-474 names what the player must have and gives', () => {
  expect(plain(conditionText({ requests: [{ itemType: 'small_key', amount: 1, action: 'check' }, { itemType: 'custom', itemId: 'herb', amount: 3, action: 'handover' }] }, [])))
    .toBe('Must have Small key · Gives 3 × herb')
  expect(plain(conditionText({ checkpointId: 7, requests: [{ itemType: 'rupee', amount: 9, action: 'check' }, { itemType: 'rupee', amount: 5, action: 'handover' }] }, []))).toBe('Must have 9 × Rupee, a checkpoint · Gives 5 × Rupee')
  expect(plain(conditionText({ checkpointId: 7 }, []))).toBe('Must have a checkpoint')
})
