# HUD and menus

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

## HUD settings

`project.hud_settings` changes the look of the HUD in one project. It is `NULL` for the built-in HUD. `PUT /api/projects/{id}/hud-settings` replaces it, `DELETE` resets it, and no other endpoint changes it. Every value is optional:

| Value | If it is missing |
|---|---|
| `icons`: `fullHeart`, `halfHeart`, `emptyHeart`, `rupee`, `smallKey`, `bossKey` | The drawn icon |
| `showHealth`, `showRupees`, `showKeys` (small keys and boss key) | Visible |
| `alwaysShowSmallKeys` | Zero small keys are shown only in a dungeon |
| `padCounters` | Numbers without leading zeros |

- An icon refers to a sprite and stores the area of one frame. There are no copies of the image.
- A new icon must belong to a sprite of the project (`SpriteReferences`). If the sprite is deleted later, the reference stays. It blocks neither loading nor saving nor a reset.
- Defaults are not stored and the backend does not know them. `hudOptions` in `editor:model/hudSettings.ts` adds them.
- The options change only the HUD. The item slots are always visible. The page "Items" of the menu always shows all exact numbers.
- `ConfigurePlayerMenuDialog` in `components/player-menu` edits a draft of them. Its sample is drawn by `drawHud`, the same function as in the game.
- `hudIconImages` in `editor:preview` cuts the frames out of the sheets and fits them into the size of the drawn icons (`HUD_ICONS`), before anything is drawn. An icon whose sprite or frame is missing is left out, and `drawHudIcon` draws the built-in one.
- `GameOverlay` prepares the icons before the engine starts, from the project of this start. The HUD and the page "Items" of the menu use the same ones.

See [menu controls](items.md#items-and-controls).

## Preview

| Module | Responsibility |
|---|---|
| `hud` | From left to right, as in the Zelda games for the Game Boy: the two item slots in brackets, the keys above the rupees, and the hearts, which start in the upper row. Health is always shown as hearts, 10 per row and at most 20, which is also the highest maximum of the player (`MAX_HALF_HEARTS`). The slots show the items that `J` and `L` use, but no demo items. `drawItemIcon` draws their icons, also on the page "Items". The HUD is drawn from values that are read again for every picture. Everything has a fixed place in it (`HUD_REGIONS`), so that no value covers another one. Small keys are shown in a dungeon also without a key |
| `PauseMenu` | Which page of the menu is open, and which page gets a key. Each page has its own controls (`MenuPageControls`). It does not draw anything |
| `WearablesMenu` | Which tunic and boots the player wears, one of each. They are examples without an effect, kept until the preview closes |
| `mapOverview` | What the page "Map" shows for the current map: the layout of its dungeon or world, or the overworld for an area and a map without a group. Without the needed data it returns a reason instead of a guess |
| `pauseMenuDrawing`, `itemsPage`, `wearablesPage`, `mapPage`, `menuShapes` | Draw the frame of the menu with its titles and keys, the pages, and the shapes that the pages share |
| `pixelArt`, `pixelText` | The colors, pictures and letters of the HUD and the menu, drawn at whole pixels. Names with characters that the bitmap font does not have use the font of the browser |
