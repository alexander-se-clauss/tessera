# Assets and images

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

Files are stored below `asset.storage.base-path`, by default `backend/data/assets` when the backend runs in `backend/`. `AssetStorageConfig` serves this folder at `/assets/**`.

| Path below the base path | Content |
|---|---|
| `projects/{projectId}/tilesets/` | Composed tileset images |
| `projects/{projectId}/sources/` | Original images that tiles are cut from, named by their SHA-256 |
| `projects/{projectId}/audio/` | Uploaded music and effects, named by the ID of their clip |
| `imports/{uuid}/` | Source image and extracted tiles of an asset import |

Images are private to the owner of the project. `SecurityConfig` asks `AssetAccessService` for every request below `/assets`. Signed-out users get 401, and other accounts 403. Files at other locations are not served.

An `<img>` cannot send the `Authorization` header. Login, registration and `/api/auth/me` therefore also set the token as a cookie (`AssetCookie`). Browsers send it only below `/assets`, and the backend ignores it everywhere else. `/api/auth/logout` removes it. The cookie belongs to the last account that signed in, so a second account in another tab of the same browser cannot load its images.

Browsers do not cache them because of Spring Security's default `no-store` header.

## Three ways to store images

- **Composed tilesets** are what the UI creates today. The backend copies selected regions of a stored source image into one image that is 256 px wide and grows in height (`TilesetComposer.addTiles`). `TilesetImageStorage` reads and writes the files. `tile_map` describes each used slot by its `"col,row"` key, including animation frames. `editor_groups` assigns slots to groups with collision settings. The tile index is `row * columns + col`. An edit starts from the stored image. If that cannot be read, the edit fails with 409 and changes nothing.
- **Character sprites** are not stored as files. `ImportSpriteDialog` sends the PNG as a data URL, which is saved in `tileset.image_url`. Animation states are in `tileset.metadata`. The state of a direction can mirror the opposite one, left and right horizontally, up and down vertically: `mirrorOf` is the ID of that state, and `frames` is empty. The source must have own frames (`SpriteStateValidation`, `validateStates`). `editor:model/stateMirror.ts` resolves the link for the dialog and `spriteAnimation.ts` for the game, where a broken link counts as a missing direction. Unlinking copies the frames with `flipX` or `flipY`, so that they look the same. Each state frame can also set `flipX` independently. If absent, the legacy `flip` value applies, defaulting to false. A frame can have [parts](data-model.md#parts-of-sprites) that are cut from other sprites. `useActorImages` loads their sheets for the editor and `loadSpriteImages` for the game.
- **Asset imports** split a PNG into unique 16×16 tiles, each stored as a file (`AssetImportService`). If an import fails, its files are deleted after the rollback. The API and the read paths still exist, but no UI component calls this import anymore.

`EditorMapper` returns `editor_groups` as the tileset's groups. If they are empty, it falls back to the `tile_group` rows of the asset import.

Tile and sprite source sheets share `AssetCanvas` in `editor:components`. It places the toolbar, the viewport and any controls below the image. `AssetImage` draws the pixelated sheet and the grid of complete cells inside the same zoom transform. The tile source row and the Image section in the sprite sidebar share `UploadImageButton` to choose a PNG. `ImportSpriteDialog` opens directly in `SpriteWorkspace` and saves from there. New sprites use a 16×16 grid. Reusing a sheet copies the saved image URL into a new character tileset with its own name and metadata. Editing preserves the stored name and dimensions, even when replacing the image. `SourceRegionPanel` and `FramePicker` supply their selection gestures and overlays. Only the edited sprite sheet offers color removal.

The original images are kept in `source_image` (`SourceImageService`). A project stores the same file only once, whatever its name is, and keeps it until the project is deleted. The dialog stores a new image as soon as it is uploaded, and lists all stored images of the project (`SourceImageList`). Each slot remembers its region: `"source": {"imageId", "x", "y", "width", "height"}`. Every animation frame and state sprite has its own slot and its own region. The region stays with a tile that is moved or duplicated to another tileset. Changing X or Y in the dialog cuts the tile again into the same slot (`TilesetComposer.restitchTile`), so maps show the corrected tile. Tiles that were imported before TESS-257 have no source. Their pixels are uploaded by the browser when their animation changes (`createAnimationBlob`), and they have no X and Y.

See [tile editing](../features/tilesets.md) for image edits and slot placement.

## Audio

`AudioClipService` in `backend:editor/audio` stores uploaded clips as they are, without transcoding. `AudioFormatDetector` recognizes the format by the content, and the extension of the stored file decides about its MIME type. The files follow the same access rule as images, so an `<audio>` element or a `fetch` below `/assets` works with the cookie. See [music and sounds](../features/audio.md) for formats and limits.

## File lifecycle

Every change of the image of a composed tileset writes a new file. After the commit, `TilesetService` deletes the previous file, unless another tileset uses it. Deleting a tileset or a project also deletes its composed images. The file of an audio clip is deleted with the clip or the project, and after the rollback of an upload. After a rollback, the previous files are still there.

**Gap:** Files below `imports/` are never deleted, and a file written before a rollback stays behind. `scripts/reset_editor_data.sh` removes only `imports/`, not `projects/`.
