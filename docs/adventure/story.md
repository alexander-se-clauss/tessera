# A village that changes

[Village adventure](README.md) · [Story phases](../features/story.md) · [Conversations in story phases](../features/npcs.md#conversations-in-story-phases)

A short story in three phases. In **Standard**, an elder asks for help. In **Search**, the scout has moved, the way to the ruins is open and a boss waits there. In **Homecoming**, the boss is defeated and the elder welcomes the player. You build each map only once.

`frontend/browser-tests/story.test.ts` builds and plays this example.

## Before you start

You need a project with a player that can strike, a character sprite, a solid object tile for the barricade and an enemy type for the boss. The [village adventure](README.md) and the [practice room](../practice-room/README.md) show how to make them. Do not change a project that you want to keep: make a new one.

Create two maps of two rows, **Village** with 8 columns and **Ruins** with 6. Positions are written as (column, row) and start with 0 in the upper left corner.

```text
Village                Ruins
  01234567               012345
0 E@.B...P             0 P@..G.
1 XS......             1 ......
```

`@` player at the start or on arrival, E elder, S scout, B barricade, P portal, G boss, X end of the game.

1. Paint the ground of both maps. It is the same in all phases.
2. Place Game Start at (1,0) of the village.
3. Place a warp at (7,0) of the village that leads to (1,0) of the ruins, and one at (0,0) of the ruins that leads to (6,0) of the village.
4. Place a Game End at (0,1) of the village. The scout is in the way until the search begins.

## 1. Name the phases

**Project → Story…**, then **Add phase** twice: `Search` and `Homecoming`. **Save Changes**. **Phase** above the list of maps now chooses the phase that you see and edit.

## 2. Standard

Keep **Standard** as the phase.

1. Tab **NPCs**: place the elder at (0,0). Under **Says**, choose **New message** and write "Will you help us?".
2. **Add answers or gifts…**: add the answers "No" and "Yes". "Yes" leads to a new step with the text "Then go!". Under **Story**, choose **Standard**, so that this answer goes on to Search. **Save dialog**.
3. Place the scout at (1,1), with the new message "I keep watch.".
4. Tab **Objects**: place the barricade at (3,0).

## 3. Search

Choose **Search** as the phase. Everything from Standard is there.

1. Select the scout and change its column to 3. It keeps its message.
2. Select the elder. **Says** shows "As in Standard". Choose **Edit in Search**, then **Edit dialog…**, and change the question to "Still here?".
3. Remove the barricade with the eraser.
4. Open the ruins and place the boss at (4,0). Set **Returns** to **Never** and turn on **Boss** and **Sends trigger**.
5. Tab **Events**: choose **Story** and click (5,1). It starts with **From phase** Search. Let it run **When it receives a trigger**, with the ID of the boss.

## 4. Homecoming

Open the village and choose **Homecoming**. The scout is at its new place and the barricade is gone, because this phase inherits from Search. Only the elder needs something else: select it, and choose **New message** under **Says**. Write "Welcome home!".

## 5. Compare the phases

| | Standard | Search | Homecoming |
|---|---|---|---|
| Elder | "Will you help us?" | "Still here?" | "Welcome home!" |
| Scout | (1,1) | (3,1) | (3,1) |
| Barricade | (3,0) | gone | gone |
| Boss | not there | (4,0) | (4,0), defeated in the game |

Switch between the phases above the list of maps. The ground never changes. If something is wrong in one phase, **Story phase** in the inspector tells where it comes from and takes a change back.

## 6. Play

A test always starts in Standard, whatever phase the editor shows.

1. Try to go right. The barricade stops you.
2. Talk to the elder and answer "No". Nothing changes.
3. Answer "Yes". When the dialog closes, the scout is at its new place and the way is open.
4. Go through the portal and defeat the boss. The story goes on to Homecoming.
5. Go back and talk to the elder. The boss does not return, and the scout stays where it is.
6. Go to (0,1), where the scout was in the way at first. The game ends. **Restart** begins in Standard again, with the barricade and the scout at their first places.

## If something does not work

- **The story does not go on.** The event or answer works only in its phase. Look at **From phase**, and at **Problems** in the tab Events.
- **The boss is already defeated, but nothing happened.** Its trigger was sent in another phase and is lost. Place the boss only from the phase on in which it matters, as above.
- **A change is in all phases.** It was made in Standard, and later phases inherit it. Tiles and events are always the same in all phases.
