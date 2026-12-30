# Practice room

Two small rooms to try out the game. The first one is for items: a sword and a hammer with different art, timing, reach, contact tags and damage. The [second one](#6-enemies) is for enemies: one patrols and hurts by touch, the other one follows the player and attacks. You build them from an empty project, only with the editor. All images in this directory were drawn for these rooms.

![The room at the start](game-start.png)

| File | Content |
|---|---|
| `hero.png` | Cells of 16×16 px. Upper row: standing down, up, right, left. Lower row: the same directions with a stretched arm |
| `items.png` | Sword pointing right, up, down, then hammer pointing right, up, down |
| `room.png` | Floor, wall, bush, cut bush, target, broken target, straw, scattered straw, switch off, switch on, closed door, open door, fence |
| `imp.png` | Cells of 16×16 px, in the columns down, up, right, left. Rows: standing, walking, windup, strike. Last row: the three pictures of the defeat |

Positions are written as (column, row) and start with 0 in the upper left corner. All other numbers are pixels.

## 1. Project and sprites

1. Create the project "Practice room".
2. **Assets → Import Sprite…**: upload `items.png`. The grid is 16×16. The state `idle` needs a frame: click any cell. Save.
3. **Import Sprite…** again: upload `hero.png`. `idle` is the first cell.
4. **Add state → walk → Add walk**. This is one state with four directions, and it opens with **Up**. Choose each direction and then click its standing cell.
5. **Add action** beside **Actions**, enter `Swing`, then **Create action**. Do the same with `Smash`. There is no preset for attacks: both are your own actions. An action opens with **Down**.
6. Fill **Down**, **Up** and **Right** from the tables. Both steps of a direction use the same pose, the cell of the direction in the lower row of `hero.png`. For each step:
   1. In the tab **Pose**, click the cell and enter the **Duration**. A second click on the same cell removes it again.
   2. In the tab **Held art**, choose the sheet `items`, click the picture, and set **Order** and **Offset** (X, Y in the tables).
   3. **Add step** inserts the next step. It is empty and has the duration of the step before.
7. For **Left**, choose **Mirror right**. Save.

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

1. **Assets → New Tileset…**: `Room`, for the background, with tiles of 16×16. Upload `room.png`. Click the floor in the image and add it to the first group. Add wall and fence, one after the other, to a second group of the type **Wall**.
2. Close the source image to see the groups. Select the fence, open **Collision**, choose **Custom** and drag over the post only (columns 6 to 9, all rows).
3. Create the tileset `Props` of the type **Object** with the same image. Put bush, target, door, straw and switch into the first group. Put their second pictures (cut bush, broken target, open door, scattered straw, switch on) into a second group: a state can only show a picture that is a tile.
4. Select each tile of the first group and turn on **Stateful object** in the tab **States**. Name the default state, add the second one, and choose its picture and collision. In the tab **Reactions**, turn on **Destructible** for target and straw, and add the contact tags.

| Tile | First state | Second state | Reactions |
|---|---|---|---|
| Bush | Whole, solid | Cut, passable | `blade`: Switch state → Cut |
| Target | Whole, solid | Broken, passable | `blade` and `blunt`: Take damage. Hit points 2, When destroyed: Broken |
| Straw | Whole, passable | Scattered, passable | `blade`: Take damage. Hit points 1, When destroyed: Scattered |
| Switch | Off, solid | On, solid | `blunt`: Switch state → On |
| Door | Closed, solid | Open, passable | None, but a transition Closed → Open |

## 3. Map

1. Create the map "Practice room" with 10×8 tiles. Fill it with floor: with **Rect**, drag over the whole map first and then click the tile. Then paint walls with the brush around the border and at (7, 1), (7, 3) and (8, 3), and the fence at (5, 5).
2. Place the objects: straw (3, 1), door (7, 2), targets (1, 3) and (6, 5), bush (5, 3), switch (3, 5).
3. Select the switch and turn on **Sends trigger**. Then select the door, set the **Condition** of its transitions to **On trigger**, turn on **Listens to trigger** and choose the ID of the switch.
4. **Events** tab: choose **Game Start** and click the tile (3, 3).

## 4. Items

**Player → Configure player…** with the sprite `hero`. The collision box is 12×10 at the offset 2, 6, and the walking area 12×5 at 2, 11.

In **Items & Actions**, create two items. Each one needs a new action, a menu icon from the sheet `items`, and contact areas in step 2 of **Down**, **Up** and **Right**. The left side follows the right side.

| | Sword | Hammer |
|---|---|---|
| Animation | Swing | Smash |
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

## 6. Enemies

![The enemy room at the start](enemy-start.png)

### Sprite

1. **Import Sprite…**: upload `imp.png`. `idle` is the first cell.
2. **Add state → walk → Add walk**. For each direction, click the standing cell and then the walking cell below it. Both are frames of 150 ms.
3. **Add state → die → Add die**. Click the three cells of the last row. An enemy plays this state once when it is defeated.
4. **Add action**, enter `Claw`, then **Create action**. For **Down**, **Up** and **Right**, click the windup and then the strike of the direction: they become two steps. Step 1 takes 350 ms, so that the player can get away, and step 2 takes 200 ms.
5. For **Left**, choose **Mirror right**. Save.

### Enemy types

**Enemies → Configure Enemies… → New enemy**, twice. Both have the sprite `imp`. Leave everything else as it is, also the collision box. Save each one before you create the next.

| | Guard | Hunter |
|---|---|---|
| Movement | Patrol, horizontal, 3 tiles | Stand |
| Notices the player | Off | On: range 4, gives up at 6, needs a clear view, follows the player |
| Damage on touch | 1 half heart | 0, so that only its attack hurts |
| Hit points | 2 | 4 |
| Returns | On leaving the map | On leaving the map |

The hunter gets one attack in the tab **Attacks**:

1. **New attack**, name it `Double claw`. Range 0.5 tiles, cooldown 1000 ms. It starts with one action, `Claw`, with a damage of 1 half heart.
2. For **Down**, **Up** and **Right**, select step 2 of the animation and **Add area**. The suggested area of 16×16 in front of the enemy fits. The left side follows the right side.
3. **Add pause** with 400 ms.
4. **Add action**: `Claw` again, with a damage of 2 half hearts. It needs its own contact areas, as in step 2.
5. **Play** beside the sequence shows the whole attack. Save.

### Map

1. Create the map "Enemy room". Paint floor and walls as in the [first room](#3-map), but with a wall at (5, 5) instead of the fence.
2. Place the door at (7, 2). In the tab **Enemies**, place the guard at (2, 2) and the hunter at (7, 5).
3. Select the guard and turn on **Sends trigger**. Do the same with the hunter. It gets another ID: enter the ID of the guard. The trigger is sent when the last enemy with this ID is defeated.
4. Select the door in the tab **Objects**. Set the **Condition** of its transitions to **On trigger**, turn on **Listens to trigger** and choose this ID.
5. Change to the tab **Background**, right-click (1, 5) and choose **Test from here**. The preview now starts in this room when its map is open. In the tabs **Objects** and **Enemies**, a right-click deletes instead.

## 7. Play against the enemies

The rules are in the [enemies guide](../features/enemies.md). The hammer does twice the damage of the sword.

| Try | Result |
|---|---|
| Watch the guard | It walks 3 tiles and back, and does not care about the player |
| Walk into the guard, or stand in its way | Every touch costs half a heart. After it, the player is invincible for a moment |
| Stand at (4, 5), left of the single wall | The hunter does not see the player, although it is close enough |
| Go one step up from there | The hunter comes around the wall and stops in front of the player |
| Go one step up and back behind the wall at once | The hunter loses the player, gives up after a second and walks back to its place |
| Stand still beside the hunter | It raises its arms and strikes, pauses and strikes again. This costs half a heart and then a whole one |
| Walk away while it raises its arms | It finishes both strikes on the spot and hits nothing |
| Sword on the guard | It is defeated with the second strike, plays its defeat and disappears. The door stays closed |
| Hammer on the hunter | It is defeated with the second hit. The door opens at this moment |
| Defeat both in the other order | The door opens with the guard |
| Defeat one and lose all hearts to the other | The player starts again at (1, 5). The other one is back at its place, the defeated one stays away |
| Open the menu during an attack | Both enemies wait and go on afterwards |
| **Show contacts** | Shows the collision boxes, the range of the hunter and the area of its strike |

| Windup | Strike with **Show contacts** | Both defeated |
|---|---|---|
| ![The hunter raises its arms](enemy-windup.png) | ![The contact area of the claw reaches the player](enemy-strike.png) | ![The door opens with the defeat of the last enemy](enemy-door.png) |
