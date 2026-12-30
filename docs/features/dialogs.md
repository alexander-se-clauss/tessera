# Dialogs

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

A **Message** event shows a text to the player, or a dialog with answers. A sign, an [NPC](npcs.md#conversations) and a chest all use the same event. The [data model](../architecture/data-model.md#dialogs) describes how a dialog is stored, and the [preview engine](../architecture/preview-engine.md#main-loop) how it stops the game.

## When it opens

| Message | Setting under **Runs** |
|---|---|
| Sign | "With the action key", in front of it. A new message starts with this |
| NPC | "With the action key". Choose the message under **Says** in the inspector of the NPC |
| Introduction | "When the player enters the tile". It is shown once per entry, and also at the start on this tile |
| Chest, lever or defeated enemy | "When it receives a trigger", with the ID that the sender has |

With **Only once**, the message is used up as soon as it was shown, whatever the player answers. See [when an event runs](objects.md#when-an-event-runs) for this and for its reset.

## Writing a dialog

A simple message needs only its text. **Add answers or gifts…** turns it into a dialog of steps. A step has a text, and then its answers, another step or the end.

- **Steps** follows the dialog from **Start**. Expand or collapse a step with its arrow. **Go to** and **Back to** open a shared or earlier step. Steps outside the conversation remain editable under **Unreachable steps**. **Must have**, **Gives** and **Receives** name a check, a payment and a reward at the step or on the way where it takes place.
- `DialogEditor` edits a draft. **Save dialog** needs a text in every step, links that exist, and a way out of every step. Closing with changes asks first.
- Deleting a step does not change the links to it. They are marked until they lead elsewhere.
- A deleted item or checkpoint is also marked, but does not prevent saving. Its requirement is never met.
- Checks and rewards have [their own places](#checks-and-rewards). A conflict, for example after a link has changed, is explained and has to be corrected before saving. Nothing is removed on its own.
- The first answer of a step takes over its conditions and rewards, because a step with answers has none itself.
- A dialog with a single step, and without answers, conditions and rewards, is stored as a text.
- The text of before stays stored with a dialog. **Use only a text** returns to it.

## In the game

- The box has a fixed size. A long text is split into pages of three lines, and the answers follow on their own page after the last one. A long list of answers scrolls.
- `K` shows the next page, confirms an answer and closes the last page. `W` and `S` or the arrow keys select an answer.
- Everything else stands still until the dialog is closed: the player, enemies, timers, state changes and the menu. The key that closes it does nothing else.
- Dialogs that open at the same time follow one another.
- A message without visible text shows nothing and is not used up.

### Checks and rewards

Plain conversation needs neither. Otherwise, a step together with its answers either checks something or gives a reward:

| | Where | What follows |
|---|---|---|
| **Check** (**Player must have**) | Any step or answer, also before a question or before the end | One way for success and one for failure |
| **Reward** (**Player receives**) | A step or an answer that ends the dialog. Also a message with a single step | The end. Only a failure can lead to another step |

- For a reward with a condition, let the check lead to a last step that gives the reward.
- **Player gives** is a payment. It can stand alone, next to a check, or next to a reward as a trade.
- Put both sides of a trade on the same answer or step, so that nothing is lost if the reward does not fit. If the payment leads to a last step with the reward, it is already gone by then. The editor points that out.

Older dialogs can have a check and a reward together, or go on after a reward. They are played as before and stay as they are while the message is moved or changed otherwise. To save a change of the dialog itself, correct them first.

### Gifts and trades

Answers have these lists under **Conditions and rewards**, and so do steps without answers. The editor offers only what is possible at this place:

| List | Effect |
|---|---|
| **Player must have** | Is only checked, and stays with the player. Also a checkpoint |
| **Player gives** | Is checked and taken |
| **Player receives** | Is given |

An entry is rupees, keys, an [item of the project](items.md) or a counted quest item, with an amount if the player can have several. Hearts and heart containers can only be received. Keys, dungeon maps and compasses count for the map group where the player talks. A checkpoint can be on any map. It counts if it was activated in this run, also if another one was activated later.

- **Step with only a reward:** a gift. It is given when the step opens, by the rules of pickups. Hearts and rupees stop at the maximum, and an item that the player already owns is left out.
- **Answer:** everything happens at once when the player confirms, or not at all. Answers are never hidden, and there is no hint before that. An answer fails if something is missing, if a reward is already owned or if a reward does not fit completely, such as hearts at full health. Then nothing is taken, and the dialog goes on with the step under **If the answer fails**.
- **Step with conditions:** its text is shown first. When the player closes it, the check decides like the one of an answer, and the dialog goes on with the next step or with the one under **If the step fails**. A trade gives its reward only on success.
- Several costs of the same item add up. What is handed over makes room for the rewards.
- An item that is handed over also leaves its slot. A new one goes into the first free slot.
- If an older dialog leads back to an earlier step, its gift is not given again. The same is true for an answer or a check that takes nothing. One that takes something can be repeated, because the player pays again.
- Each time the message runs, it gives its gifts again. **Only once** prevents that. It also uses the message up if a trade fails.

Older dialogs store a required item, a minimum of rupees and a price in their own fields. The editor shows them in the same lists, and stores them as entries when one of the lists is changed.

### Advancing the story

In a project with [named phases](story.md), an answer can lead to the next one, for example when the player accepts a request. Under **Story**, choose the phase in which the answer does this. The inspector shows the phase that follows. The last phase cannot be chosen.

- Only an answer that succeeds counts. A refusal, a missing item or a price that the player cannot pay leaves the story as it is.
- The story goes on when the dialog ends: after the last text, and before the player can move again. Until then, everything in the game stays as it is.
- A conversation goes at most one phase further, however many answers the player gives.
- In any other phase, the answer works as usual, but without an effect on the story.
- If the phase after the chosen one is deleted, the editor marks the answer. The dialog can still be saved. The chosen phase itself cannot be deleted.

### Resets

A dialog has no memory: it starts with its first step each time. Rupees and items stay as they are when a map is left or the player respawns. A new preview starts fresh, without collected rupees, items and activated checkpoints.

## Example: an NPC that sells something

1. In the tab **NPCs**, choose a sprite and click a cell. Under **Says**, choose **New message**.
2. Write "A potion for 5 rupees?" and choose **Add answers or gifts…**.
3. Add an answer "Buy". Under **Player gives**, add 5 rupees. For **Leads to**, choose **New step**. Do the same under **If the answer fails**.
4. Add an answer "Leave". It leads to the end of the dialog.
5. Select step 2 and write "Enjoy it!". Select step 3 and write "Too expensive for you.". Then choose **Save dialog**.
6. Play, stand next to the NPC, look at it and press `K`.

To trade items instead, add three quest items with the ID `herb` under **Player gives**, and the sword of the project under **Player receives** of the same answer, and let it end the dialog. For a free gift, leave out the answers and add the item to the step.

To reward a player who has a key, write "Show me the key." and add the key under **Player must have**. Let the step lead to a new step "Here is your reward." with the rupees under **Player receives**, and choose another step under **If the step fails**.

## Example: a chest with a dialog

1. Place an [object with states](objects.md#tile-definitions), such as a closed and an open chest, and set its transition to "On interact".
2. Choose the interaction **Collect** and 5 rupees as loot.
3. Turn on **Sends trigger** and choose the condition **On loot collected**.
4. In the tab **Events**, choose **Message** and the **Brush**, and click any cell of the same map. Let the message run **When it receives a trigger**, with the ID of the chest, and write "You found 5 rupees.".
5. Play and open the chest. Now the NPC of the first example can be paid.

The trigger is sent once, right after the loot was added, so an answer can already require the item. The opening of the chest stands still during the dialog and finishes afterwards. "On state change" is different: it is sent at the end of every change, also when the chest closes or when something else opens it without giving loot. If the chest [resets](objects.md#reset-behavior), it gives its loot and sends its trigger again. A message with **Only once** is shown again only after its own reset.

`browser-tests/dialogs.test.ts` builds and plays both examples, a trade of herbs for a sword, and a reward for showing a key.
