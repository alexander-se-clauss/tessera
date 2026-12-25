import type { ItemProblem } from '../../model/itemLinks'

/** Tells what is missing and what to do. */
export function itemProblemText(problem: ItemProblem, spriteName: string, facing: string): string {
  switch (problem) {
    case 'missing_action_set': return 'This item has no action.'
    case 'missing_binding': return `No animation of ${spriteName} is chosen for this action.`
    case 'missing_sprite_action': return `The chosen animation does not exist on ${spriteName}. Choose another one.`
    case 'missing_held_art': return 'The held art of this animation is missing. The item does nothing until the art is replaced in the sprite.'
    case 'lost_contact_areas': return 'Contact areas have no step any more and hit nothing.'
    case 'missing_sequence': return `This animation has no steps for “${facing}”. Add them in the sprite.`
    case 'broken_mirror': return `“${facing}” mirrors a side without steps. Add them in the sprite.`
  }
}
