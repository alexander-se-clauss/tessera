# Village adventure

A small game from start to victory: read a sign in the village, enter the ruins through a portal, find a key, open a door, defeat a boss and return to the village with the flag. You build it from an empty project, only with the editor.

| Village | Ruins |
|---|---|
| ![The village at the start](village.png) | ![The ruins on arrival](dungeon.png) |

| File | Content |
|---|---|
| `adventure.png` in this directory | Grass, tree, sign, key, portal, checkpoint, flag. Drawn for this adventure |
| [`items.png`, `hero.png`, `room.png`, `imp.png`](../practice-room) | The images of the [practice room](../practice-room/README.md) |

The guide [A village that changes](story.md) shows how such a world can go on with a story.

Positions are written as (column, row) and start with 0 in the upper left corner. All other numbers are pixels.

## 1. Project and sprites

1. Create the project "Village adventure".
2. Import the sprites `items` and `hero` as in [section 1 of the practice room](../practice-room/README.md#1-project-and-sprites). The hero needs `idle`, `walk` and the action `Swing`. Leave out `Smash`.
3. Import the sprite `imp` as in [section 6 of the practice room](../practice-room/README.md#sprite), with `walk`, `die` and the action `Claw`.

## 2. Tiles

A click in the source image selects one tile. Add it to the group before you select the next one. **Change image** switches between the images that you have uploaded.

1. **Assets → New Tileset…**: `World`, type **Background**, tiles of 16×16.
   - First group: upload `adventure.png` and add grass, portal, checkpoint and flag. Then upload `room.png` and add the floor, its first tile.
   - **New group**, type **Wall**: the wall from `room.png` and the tree from `adventure.png`.
2. **Assets → New Tileset…**: `Props`, type **Object**.
   - First group: sign and key from `adventure.png`, and the closed door from `room.png`.
   - **New group**: the open door from `room.png`.
3. Select the closed door in the first group. In the tab **States**, turn on **Stateful object** and name the default state `Closed`. **Add** a second state `Open` with the collision **Passable**. Click its empty picture and then the open door in the source image. Under **Transitions**, choose **Add**: it goes from Closed to Open.

## 3. Maps

1. **Maps → New Map…**: `Village`. It stays outside of any group.
2. **Add group** above the list of maps: `Ruins`, type **Dungeon**. Then choose **Add map to group** beside it and name the map `Dungeon`.
3. The grid of the group is still open. Otherwise click the name `Ruins`. Click the cell 0,0 and then `Dungeon` in the inspector to place the map there. The page "Map" in the menu of the game needs this.
4. Paint both maps in the tab **Background**. With **Rect**, drag over the whole map and then click the grass, or the floor for the dungeon. Paint the rest with the brush.

```text
Village                 Dungeon
  0123456789              0123456789
0 TTTTTTTTTT            0 WWWWWWWWWW
1 T.....T.FT            1 W...W...PW
2 T.....T..T            2 W...W...WW
3 T.....T..T            3 WP..W....W
4 T.....TTTT            4 WWWWWW.WWW
5 T.......PT            5 W..W.....W
6 T........T            6 WP.C....PW
7 TTTTTTTTTT            7 WWWWWWWWWW
```

T tree, W wall, P portal, C checkpoint, F flag, `.` grass or floor.

The garden with the flag is closed on all sides. The only way in is the portal at the end of the ruins.

## 4. Player and boss

1. **Player → Configure player…**: choose the sprite `hero`. The collision box stays 12×10 at the offset 2, 6, and the walking area 12×5 at 2, 11.
2. Create the sword as in [section 4 of the practice room](../practice-room/README.md#4-items), without the hammer. In **Starting Equipment**, check it and put it into slot J. Save.
3. **Enemies → Configure Enemies… → New enemy**, with the sprite `imp`:

| Setting | Value |
|---|---|
| Name | Boss |
| Movement, On its own | Stand |
| Notices the player | On. Keep range 4, gives up at 6, clear view, follow the player |
| Touch | 1 half heart |
| Hit points | 4 |

4. In the tab **Attacks**, choose **New attack**. It starts with the action `Claw`. Set the damage to 2 half hearts. For **Down**, **Up** and **Right**, select step 2 of the animation and **Add area**. The suggested area fits, and the left side follows the right side. Save.

## 5. Objects and boss in the dungeon

Open the map `Dungeon`. Place with the brush, then change to **Select** and click the object to edit it.

1. Tab **Enemies**: place the boss at (6, 2). Select it, set **Returns** to **Never** in the Inspector and turn on **Sends trigger**.
2. Tab **Objects**:

| Object | Position | Settings |
|---|---|---|
| Key | (2, 1) | Collision **Passable**. Interaction **Collect**, loot **Small key**, amount 1 |
| Closed door: the locked door | (6, 4) | Transitions: condition **On interact**, required item **Small key**, **Use up** checked |
| Closed door: the gate | (7, 1) | Transitions: condition **On trigger**. Turn on **Listens to trigger** and choose the ID of the boss |

The reset behavior of all three stays **Never**, like the return of the boss. So nothing that the player has achieved is lost after a defeat.

## 6. Events

Place the events in the tab **Events** in the same way. For a warp, choose the destination map and then click the arrival tile in its picture. Only this click saves the destination.

| Map | Event | Position | Settings |
|---|---|---|---|
| Dungeon | Warp | (1, 6) | To Village (8, 5) |
| Dungeon | Warp | (8, 6) | To Dungeon (1, 3) |
| Dungeon | Warp | (1, 3) | To Dungeon (8, 6) |
| Dungeon | Warp | (8, 1) | To Village (7, 3), in the garden |
| Dungeon | Checkpoint | (3, 6) | None |
| Village | Warp | (8, 5) | To Dungeon (1, 6) |
| Village | Message | (3, 2) | Text: `The ruins took our flag! Beat the boss and the way to the garden opens.` |
| Village | Game End | (8, 1) | Victory message: `The flag is ours again. The village is safe!` |
| Village | Game Start | (2, 5) | None |

In the tab **Objects** of the village, place the sign at (3, 2), in the cell of the message. The sign is only the picture, the event has the text.

**Problems** in the inspector of the Events tab now says "No problems found."

## 7. Play

Wait for "Saved" in the top bar, choose **Project → Close Project** and open the project again. Then press **Play**. The game starts in the village, whichever map is open. The controls are in the [items guide](../features/items.md#items-and-controls).

1. Stand below the sign, look up and press `K`. `K` also closes the text.
2. Walk into the portal at (8, 5). You arrive in the ruins.
3. Walk over the checkpoint. There is no way around it.
4. The door at (6, 4) is locked. Take the portal at (8, 6) to the closed chamber, walk over the key and take the portal back.
5. Look at the door and press `K`. It uses up the key, and the boss comes for you.
6. Stay below the door, look up and strike with `J`. The boss has to come through the doorway. It is defeated with the fourth hit, and the gate opens.
7. Go through the gate into the last portal. You arrive in the garden. Walk to the flag.

| Boss | Garden |
|---|---|
| ![The boss comes through the open door](boss.png) | ![The player arrives in the garden](garden.png) |

| Try | Result |
|---|---|
| Stay on a portal after arriving | Nothing happens. It works again after leaving the tile and coming back |
| Go back to the village through the first portal | You arrive on the portal there, and it leads to the ruins again |
| Press `K` at the door without the key | It stays closed |
| Lose all hearts to the boss and choose **Respawn** | You are at the checkpoint with full hearts. The door is still open. The boss is back at its place with all hit points |
| Lose all hearts and choose **Restart** | You are at Game Start. The key, both doors and the boss are as in the beginning |
| Reach the flag and choose **Restart** | The same |

Triggers reach only the map on which they are sent. This is why the boss opens a gate in the ruins, and Game End waits behind it in the village. See [triggers](../features/objects.md) and [checkpoints](../features/player.md#respawning) for the rules.
