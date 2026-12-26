# Practice room

A small room to try out items: a sword and a hammer with different art, timing, reach, contact tags and damage. You build it from an empty project, only with the editor. All images in this directory were drawn for this room.

![The room at the start](game-start.png)

| File | Content |
|---|---|
| `hero.png` | Cells of 16×16 px. Upper row: standing down, up, right, left. Lower row: the same directions with a stretched arm |
| `items.png` | Sword pointing right, up, down, then hammer pointing right, up, down |
| `room.png` | Floor, wall, bush, cut bush, target, broken target, straw, scattered straw, switch off, switch on, closed door, open door, fence |

Positions are written as (column, row) and start with 0 in the upper left corner. All other numbers are pixels.

## 1. Project and sprites

1. Create the project "Practice room".
2. **Assets → Import Sprite…**: upload `items.png`. The grid is 16×16. The state `idle` needs a frame: click any cell. Save.
3. **Import Sprite…** again: upload `hero.png`. `idle` is the first cell.
4. **Add state → walk → Select all available**, then **Add 4 states**. Give each of them the standing cell of its direction.
5. **Add action** beside **Actions**, enter `Swing`, then **Create action**. Do the same with `Smash`. There is no preset for attacks: both are your own actions.
6. Fill the steps from the tables. Choose consecutive poses on the sheet to append steps. A pick fills the selected step if that layer is empty. **Add step** inserts a blank step after the selected one and keeps only its duration. Choose **Pose** and **Held art** for each step. The poses are in the lower row of `hero.png`, the held art is in the sheet `items`. For **Left**, choose **Mirror right**.

`Swing` — step 1 takes 80 ms, step 2 takes 160 ms:

| Direction | Step 1: held art, X, Y | Step 2: held art, X, Y | Order |
|---|---|---|---|
| Down | sword right, 12, 10 | sword down, 9, 13 | In front |
| Up | sword right, 13, 4 | sword up, 10, −9 | Behind |
| Right | sword up, 10, −2 | sword right, 13, 8 | In front |

`Smash` — step 1 takes 200 ms, step 2 takes 240 ms:

| Direction | Step 1: held art, X, Y | Step 2: held art, X, Y | Order |
|---|---|---|---|
| Down | hammer right, 12, 9 | hammer down, 9, 13 | In front |
| Up | hammer right, 13, 2 | hammer up, 9, −6 | Behind |
| Right | hammer up, 9, −1 | hammer right, 13, 7 | In front |

## 2. Tiles and objects

1. Create the tileset `Room` for the background with tiles of 16×16 and upload `room.png`. Put the floor into the first group. Create a second group of the type **Wall** with the wall and the fence.
2. Select the fence in the group, open **Collision**, choose **Custom** and drag over the post only (columns 6 to 9, all rows).
3. Create the tileset `Props` for objects with the same image. Put bush, target, straw, switch and door into one group.
4. Turn on **Stateful object** for each of them and add the states. The reactions are in the tab next to it.

| Tile | First state | Second state | Reactions |
|---|---|---|---|
| Bush | Whole, solid | Cut, passable | `blade`: Switch state → Cut |
| Target | Whole, solid | Broken, passable | `blade` and `blunt`: Take damage. Hit points 2, When defeated: Broken |
| Straw | Whole, passable | Scattered, passable | `blade`: Take damage. Hit points 1, When defeated: Scattered |
| Switch | Off, solid | On, solid | `blunt`: Switch state → On |
| Door | Closed, solid | Open, passable | None, but a transition Closed → Open |

## 3. Map

1. Create the map "Practice room" with 10×8 tiles. Paint walls around the border and at (7, 1), (7, 3) and (8, 3), the fence at (5, 5), and floor everywhere else.
2. Place the objects: straw (3, 1), door (7, 2), targets (1, 3) and (6, 5), bush (5, 3), switch (3, 5).
3. Select the switch and turn on **Sends trigger**. Then select the door, set Closed → Open to **On trigger**, turn on **Listens to trigger** and choose the ID of the switch.
4. **Project → Project Properties…**: the entry point is this map, X 3, Y 3.

## 4. Items

**Player → Configure player…** with the sprite `hero`. The collision box is 12×10 at the offset 2, 6.

In **Items & Actions**, create two items. Each one needs a new action, a menu icon from the sheet `items`, and contact areas in step 2. The left side follows the right side.

| | Sword | Hammer |
|---|---|---|
| Animation of Hero | Swing | Smash |
| Contact tag | `blade` | `blunt` |
| Damage | 1 | 2 |
| Area up: X, Y, width, height | 10, −9, 5, 13 | 5, −6, 14, 9 |
| Area down | 9, 14, 5, 13 | 5, 14, 14, 10 |
| Area right | 14, 8, 13, 5 | 14, 4, 10, 13 |

In **Starting Equipment**, check both items and put the sword into slot J and the hammer into slot L. Save.

## 5. Play

The controls are in the [items guide](../features/items.md#items-and-controls). **Show contacts** in the preview shows the boxes and the area of the last use.

| Try | Result |
|---|---|
| Sword on the bush | It is cut with one strike, and the way is free |
| Sword on the left target | It breaks with the second strike. One hit of the hammer is enough |
| Sword on the straw | It is scattered, although the player can walk through it |
| Hammer on the switch | The switch turns on and the door opens. The sword does nothing here |
| Sword or hammer to the right, in front of the fence | The strike is blocked. The target behind the fence is not hit, although the area of the sword reaches it |
| Swap both items in the menu | J and L follow the items |
| Clear a slot in **Starting Equipment** | Its button does nothing |
| Rename an item or an action | Nothing changes in the game |
| Open the menu during a strike | The strike waits and goes on afterwards |
| Unlink the left side of `Swing` in **Edit Sprite…** | A warning names the sword. In **Items & Actions**, the contact areas of the right side can be copied to the left side |

| Sword | Hammer | Fence |
|---|---|---|
| ![The sword cuts the bush](game-sword.png) | ![The hammer turns on the switch](game-hammer.png) | ![The fence stops the sword](game-fence.png) |
