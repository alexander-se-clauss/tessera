# Architecture

This document describes how Tessera works today. It is not a target design. Known gaps and unclear points are marked with **Gap** or **Unclear** and summarized [at the end](#known-gaps).

- [Overview](#overview)
- [Backend](#backend)
- [Data model](#data-model)
- [Assets and images](#assets-and-images)
- [Frontend](#frontend)
- [Map editing and autosave](#map-editing-and-autosave)
- [Item actions](#item-actions)
- [Preview engine](#preview-engine)
- [Known gaps](#known-gaps)

Path prefixes used below:

- `backend:` is `backend/src/main/java/tessera/tile/backend/`
- `editor:` is `frontend/src/features/editor/`

## Overview

```text
Browser: React app
  ├── Editor ── RTK Query ──────────┐
  └── Preview engine ── fetch ──────┤
                                    ▼
                  /api/**     Spring Boot ── JPA ──▶ PostgreSQL
                  /assets/**  Spring Boot ─────────▶ files on disk
```

The preview engine runs entirely in the browser. The backend stores data and composes tileset images; it has no game logic. In development, Vite proxies `/api` and `/assets` to the backend (`frontend/vite.config.ts`).

## Backend

### Packages

| Package | Responsibility |
|---|---|
| `auth` | Registration, login, current user, `UserAccount`, bootstrap user created at startup |
| `security` | Security filter chain, JWT creation and validation, CORS |
| `editor` | REST API, services, repositories and DTOs for everything inside a project |
| `editor.tileset` | Endpoints of the tilesets and the DTOs that only they use |
| `editor.model` | JPA entities, records stored as JSON, and their converters |
| `assets` | Asset base path and the `/assets/**` resource handler |
| `common` | `ApiExceptionHandler`, `NotFoundException` |
| `config` | Flyway setup |

### Request flow

1. `JwtAuthenticationFilter` reads the `Authorization: Bearer` header. For a valid token, it sets the username and role from the token without a database lookup. An invalid token is ignored, so the request continues as anonymous.
2. `SecurityConfig` allows login, registration, logout and `/actuator/health` without a token. `/assets/**` has [its own rule](#assets-and-images). Everything else needs authentication. There are no server sessions. The health endpoint includes the database and shows no details.
3. `EditorController`, or `TilesetController` for tilesets with their tiles and tile groups, validates the request body and passes the username to a service.
4. `ProjectService` handles projects, `MapService` handles maps, and `MapGroupService` handles map groups, including the group of a map. `TilesetService` handles tilesets and tile groups. `TilesetGroups` computes the changed groups, without access to the database or to images. `TilesetComposer` changes the image and the slots of a tileset in memory, while `TilesetService` loads and stores them. `MapEventService` handles map events and `ObjectTypeService` handles object types. `AssetImportService` handles the asset import endpoints. Their public methods are transactional.
5. `EditorMapper` turns entities into the response records in `EditorDtos`. The requests and other responses of the tileset endpoints are in `TilesetDtos`. `TilesetResponse` stays in `EditorDtos`, because the asset import returns it too.

Tokens are signed with HS256 and expire after 8 hours (`app.jwt.expiration`). There is no refresh or revocation. All accounts get the role `USER`, and no endpoint checks roles.

### Ownership checks

Every project has one owner. `EditorAccessService` loads an entity by ID and compares the owner of its project with the username:

- The entity does not exist: `NotFoundException`, status 404.
- It belongs to another user: `AccessDeniedException`, status 403.

There is no central enforcement. Each service method must call the matching `requireOwned...` method itself. References inside a request, such as the tilesets used by map cells, are also checked to belong to the same project.

### Error handling

Errors have the form `{"message": "..."}`.

| Cause | Status | Handled in |
|---|---|---|
| Missing or invalid token | 401 | `SecurityConfig` |
| Wrong login data | 401 | `ApiExceptionHandler` |
| Entity of another user | 403 | `ApiExceptionHandler` |
| `NotFoundException` | 404 | `ApiExceptionHandler` |
| Validation error, `IllegalArgumentException`, unreadable body | 400 | `ApiExceptionHandler`, `AuthController` |
| `ResponseStatusException` and Spring MVC exceptions, such as an unknown path | Their own status | `ApiExceptionHandler` |
| Any other exception | 500 with a generic message, and logged | `ApiExceptionHandler` |

Errors outside of controllers are forwarded to `/error`. `SecurityConfig` permits this forward, because the original request was already checked.

## Data model

```text
user_account
└── project
    ├── map_groups
    ├── game_map ············▶ map_groups (optional, with grid position)
    │   └── map_event
    ├── tileset ·············▶ asset_import (optional)
    │   ├── object_type        (also belongs to project)
    │   └── tileset_tile ····▶ extracted_tile
    ├── source_image
    └── asset_import
        ├── extracted_tile
        └── tile_group
```

Solid lines are parents whose deletion also deletes the children in the database. Dotted arrows are other references.

- **`game_map`**: Contains its tile layers and placed objects as JSON.
- **`map_groups`**: Arranges maps on a grid (`grid_col`, `grid_row` on the map). At most one group per project is the overworld, and each cell holds at most one map. The service checks both rules, and unique indexes stop simultaneous requests. Both answer 409. The only stored designation is `map_groups.is_overworld`. Project responses derive `overworldGroupId` from that flag. Project settings ignore the ID sent by older clients.
- **`map_event`**: Has its own table and endpoints, unlike placed objects.
- **`object_type`**: Template for placed objects. Its ID is a UUID.
- **`tileset`**: Represents both environment tilesets and character sprites, distinguished by `asset_type`.

### Data stored as JSON

These columns are `jsonb`. The converters in `backend:editor/model` read and write them as a whole.

| Table | Columns |
|---|---|
| `project` | `entry_point`, `player_config`, `equipment`, `hud_settings` |
| `game_map` | `layers` (with all tile cells), `objects`, `spawn_point` |
| `map_event` | `icon_tile`, `properties` |
| `object_type` | `config` |
| `tileset` | `metadata`, `tile_map`, `editor_groups` |
| `asset_import` | `metadata` |
| `extracted_tile` | `source_occurrences` |
| `tile_group` | `tile_refs`, `metadata` |
| `tileset_tile` | `metadata` |

The database does not check references inside JSON:

- A tile cell refers to `tilesetId` and `tileIndex`.
- A placed object refers to `objectTypeId`.
- The project entry point refers to `mapId`, and the player configuration to `spriteId`.
- The editor saves the entry point and the player configuration through separate endpoints (`/api/projects/{id}/entry-point` and `/player-config`). Another tab with an older project therefore cannot reset the other setting. `PUT /api/projects/{id}` replaces all settings except the equipment and the HUD, and is not used by the frontend.
- Items, action sets and the loadout of the player refer to each other and to sprites, see [Stored item actions](#stored-item-actions).

An object type cannot be deleted while a map contains such an object, neither directly nor together with its tileset. A state of a tile or of an object type cannot be removed while an object refers to it, neither directly nor together with the tile or its group. In all cases, the API answers 409 and names the maps (`ObjectTypeUsage`).

**Gap:** Deleting a tileset through the API leaves the references of tile cells behind. Every later save of a map that uses it then fails with 404. The UI does not offer this deletion.

`map_event.object_type_id` is no longer used, because objects are stored in the map. The API rejects a value with 400. Events from before that keep their stored value.

### Map layers

A map has one layer per type: `background`, `object`, `foreground`, `collision` and `event`. `MapService` rejects duplicate types and adds a missing `object` layer. The other four are required. Placed objects are stored in `objects`, and events in `map_event`. The `object` and `event` layers are therefore normally empty. The `object` layer can still hold tiles, which the editor turns into objects when they are selected.

### Flyway

Migrations are in `backend/src/main/resources/db/migration`. Spring Boot's own Flyway integration is disabled (`spring.flyway.enabled=false`). `FlywayConfig` runs the migrations and makes JPA wait for them. Hibernate then only validates the schema (`ddl-auto=validate`).

Migrations are read from the source folder and the classpath. Identical copies count as one.

## Assets and images

Files are stored below `asset.storage.base-path`, by default `backend/data/assets` when the backend runs in `backend/`. `AssetStorageConfig` serves this folder at `/assets/**`.

| Path below the base path | Content |
|---|---|
| `projects/{projectId}/tilesets/` | Composed tileset images |
| `projects/{projectId}/sources/` | Original images that tiles are cut from, named by their SHA-256 |
| `imports/{uuid}/` | Source image and extracted tiles of an asset import |

Images are private to the owner of the project. `SecurityConfig` asks `AssetAccessService` for every request below `/assets`. Signed-out users get 401, and other accounts 403. Files at other locations are not served.

An `<img>` cannot send the `Authorization` header. Login, registration and `/api/auth/me` therefore also set the token as a cookie (`AssetCookie`). Browsers send it only below `/assets`, and the backend ignores it everywhere else. `/api/auth/logout` removes it. The cookie belongs to the last account that signed in, so a second account in another tab of the same browser cannot load its images.

Browsers do not cache them because of Spring Security's default `no-store` header.

### Three ways to store images

- **Composed tilesets** are what the UI creates today. The backend copies selected regions of a stored source image into one image that is 256 px wide and grows in height (`TilesetComposer.addTiles`). `TilesetImageStorage` reads and writes the files. `tile_map` describes each used slot by its `"col,row"` key, including animation frames. `editor_groups` assigns slots to groups with collision settings. The tile index is `row * columns + col`. An edit starts from the stored image. If that cannot be read, the edit fails with 409 and changes nothing.
- **Character sprites** are not stored as files. `ImportSpriteDialog` sends the PNG as a data URL, which is saved in `tileset.image_url`. Animation states are in `tileset.metadata`. The state of the left or right side can mirror the other one: `mirrorOf` is the ID of that state, and `frames` is empty. The source must have own frames (`SpriteStateValidation`, `validateStates`). `editor:model/stateMirror.ts` resolves the link for the dialog and `spriteAnimation.ts` for the game, where a broken link counts as a missing direction. Unlinking copies the frames with `flip`, so that they look the same.
- **Asset imports** split a PNG into unique 16×16 tiles, each stored as a file (`AssetImportService`). If an import fails, its files are deleted after the rollback. The API and the read paths still exist, but no UI component calls this import anymore.

`EditorMapper` returns `editor_groups` as the tileset's groups. If they are empty, it falls back to the `tile_group` rows of the asset import.

Tile and sprite source sheets share `AssetCanvas` in `editor:components`. It places the toolbar, the viewport and any controls below the image. `AssetImage` draws the pixelated sheet and the grid of complete cells inside the same zoom transform. The tile source row and the Image section in the sprite sidebar share `UploadImageButton` to choose a PNG. `ImportSpriteDialog` opens directly in `SpriteWorkspace` and saves from there. New sprites use the filename without its extension and a 16×16 grid. Editing preserves the stored name and dimensions, even when replacing the image. `SourceRegionPanel` and `FramePicker` supply their selection gestures and overlays. Only the edited sprite sheet offers color removal.

The original images are kept in `source_image` (`SourceImageService`). A project stores the same file only once, whatever its name is, and keeps it until the project is deleted. The dialog stores a new image as soon as it is uploaded, and lists all stored images of the project (`SourceImageList`). Each slot remembers its region: `"source": {"imageId", "x", "y", "width", "height"}`. Every animation frame and state sprite has its own slot and its own region. The region stays with a tile that is moved or duplicated to another tileset. Changing X or Y in the dialog cuts the tile again into the same slot (`TilesetComposer.restitchTile`), so maps show the corrected tile. Tiles that were imported before TESS-257 have no source. Their pixels are uploaded by the browser when their animation changes (`createAnimationBlob`), and they have no X and Y.

Blocked colors and deleted pixels are only settings (`blockedColors` and `deletedPixels` of a slot in `tile_map`). The image keeps the original pixels, and everything that draws a tile applies the settings (`editor:model/tilePixels.ts`), so pixels can be restored. The tileset dialog edits them in the tile overrides of a group, and `TilePixelSettings` copies them to the slot when the groups are saved. They stay with a tile that moves to another tileset. Tiles that were edited before TESS-237 have lost these pixels in the image.

"Import Tiles…" and "Edit Tileset…" open the same dialog (`TilesetDialog`). Only the first one starts with the source image, which can be opened and closed at any time. Groups, selection and layout are in `useTilesetWorkspace`, name and type in `useTilesetDetails`, and the source image in `useSourceImage`. `TilesetPersistence` sends all changes of a tileset one after the other, because each request changes the same groups and tiles on the server. It is a class without React that owns the queue, failed saves and the use of the responses. `useTilesetRequests` has the API calls for it, and `useTilesetDraft` connects it with the shown groups and tiles. The other hooks of the dialog only tell it what was changed. The groups are saved when nothing else is running, so a save always has the latest state and the final slots. Requests that are still waiting are sent after the dialog is closed. A new group is saved before a tile is assigned to it. Without any group, the selected regions create one in their arrangement. The header chooses the tileset and opens its name and type (`TilesetHeader`). The right column has exactly one inspector that follows the selection: `GroupForm` for the group that is chosen in `GroupList`, or `TileInspector` for the selected tile. While something is picked for a tile, its inspector stays. `LayoutPanel` has the layout of the group with the context menu of its tiles, and `useTileActions` makes the changes of a tile. An animation frame or a state sprite is picked from the source image or from a tile of the layout (`useTilePicker`). It is always a copy with its own slot, so it does not change when the original tile is moved or removed. `uploadedTile.ts` knows whether a tile has a slot already and which image it is drawn from: the source image after a tile was cut there, else the sheet. It is the only module that writes or reads the markers for this (`hash`, `sourceOccurrences`).

The position of a tile in its group is saved in `tileRefs`, parallel to `tileRefSlots` or else to `tiles`. `editor:model/tileSlots.ts` is the place that pairs these arrays. A tile without a position has the ID of its slot (tile index + 1). `findTileInGroups` in `editor:model/tileSettings.ts` returns the groups and settings of a tile for the map, the inspector, the objects and the preview. The backend only appends the slot of a new tile; the dialog saves its position with the next save of the groups. `editor:model/groupLayout.ts` gives tiles without a position, or on an occupied cell, the next free cell. When a group gets smaller, the tiles outside are marked as `unplaced` in `tileRefs` and keep their position. The dialog lists them below the layout and puts them back when the group is large enough again. The palettes do not show them. The dialog and the palettes use it, so they show the same layout.

Every change of the image of a composed tileset writes a new file. After the commit, `TilesetService` deletes the previous file, unless another tileset uses it. Deleting a tileset or a project also deletes its composed images. After a rollback, the previous files are still there.

**Gap:** Files below `imports/` are never deleted, and a file written before a rollback stays behind. `scripts/reset_editor_data.sh` removes only `imports/`, not `projects/`.

## Frontend

### Structure

| Path | Content |
|---|---|
| `frontend/src/app` | Store, router, theme, API base query, route guards |
| `frontend/src/features/auth`, `landing` | Login, registration, landing page |
| `editor:tilesets` | Endpoints and request types for tilesets and source images. Other folders import only from `index.ts` |
| `editor:pages` | `ProjectsStartPage` and `EditorPage` |
| `editor:hooks` | `useEditorSession` (project data, active map, changing the project and leaving the editor), `useMapAutosave` (draft and saving), `useEventSaves` (saving events), `useMapPainter` (routes the input of the map area to the tile tools and the placement), `useObjectPlacement`, `useEventPlacement` and `useSpawnPoint` (place, select and change objects, events and the "Test from here" cell), `useObjectTypes` (list of object types, creates missing ones), `useSameView` (keeps late answers from changing the selection on another map or tab), `useCanvasGestures` (brush strokes and dragged areas, without knowledge of the map), `useCanvasViewport` (zoom and pan), `usePreviewLauncher` (start, pause and stop the preview), `useLeaveRequest` (saves or asks before the editor is left), `useEditorDialogs` (open dialogs) |
| `editor:components`, `groups` | Editor layout, map area, inspector, dialogs, group editor. `MapCellGrid` holds the hovered cell and handles the mouse for all cells. It looks up the content of each cell in an index by position (`model/mapCells.ts`), so that hovering and painting render only the affected cells. `EditorDialogs` renders all dialogs of the editor and sends their changes to the API |
| `editor:assets`, `sprites` | Tileset import and editing, sprite import |
| `editor:model` | Editor types, slices and helper functions. `mapEdits.ts` holds the pure map changes and `mapTools.ts` what the brush and the eraser do on each tab. `useMapPainter` uses both. `placement.ts` builds the requests for new object types and events. `tileSlots.ts` converts between slots and tile indexes and finds the reference and settings of a tile in its group. `tileCollision.ts` holds the rules for solid tiles |
| `editor:preview` | `GameOverlay` and the engine |
| `editor:objects`, `events` | Settings of a placed object and of an event in the inspector. Other folders import only from their `index.ts`. `InspectorPanel` decides what is selected; `useMapAutosave` and `useEventSaves` save the changes |

**Tilesets** are split into three layers. Each one imports only from the ones above it:

1. `model/tileset.ts` has the domain types, and `tileSlots.ts` and `tileCollision.ts` the rules. They use neither React nor requests. `model/types.ts` exports the types again.
2. `editor:tilesets` has the requests. `tilesetApi.ts` adds its endpoints to `editorApi`, so there is one cache, and other endpoints such as `deleteProject` can invalidate tilesets. `editorApi.ts` must not import from here.
3. `editor:assets`, `sprites`, `hooks` and `components` use the hooks. Code without React, such as `TilesetPersistence`, imports only types from `editor:tilesets` and gets the requests as parameters.

### Routes

Defined in `frontend/src/app/router.tsx`. `app/routes.tsx` puts them into a data router, which `useBlocker` needs:

| Path | Page | Guard |
|---|---|---|
| `/` | Landing page | Only when logged out |
| `/login`, `/register` | Authentication | Only when logged out |
| `/projects` | Project selection | Logged in |
| `/dashboard` | Editor | Logged in, and a project is active |

Unknown paths redirect to `/`. The active project is not part of the URL, so reloading the editor leads back to `/projects`.

### HUD settings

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

### State

| State | Location | Survives a reload |
|---|---|---|
| Session: token, user, status | `authSlice` | Token only, in `localStorage` |
| Selection: project, map, group, tileset, tab, tile, cell, event, object | `editorSlice` | No |
| Recent projects | `recentProjectsSlice` | Yes, in `localStorage` |
| Server data | RTK Query: `authApi`, `editorApi` (with the endpoints of `tilesetApi`) | No |
| Map being edited (`draftMap`) | `useMapAutosave`, used by `useEditorSession` | No |
| Event changes that are not stored yet | `useEventSaves`, used by `useEditorSession` | No |
| Open dialogs | `useEditorDialogs`, used by `EditorPage` | No |
| Preview status | `usePreviewLauncher`, used by `EditorPage` | No |

On startup, `AppShell` loads the current user if a token is stored. If that fails with anything but a 401, it keeps the token and offers to try again or to sign in.

`useEditorSession` loads the project data and opens another map when the active one is missing. It also is the only place that closes the project or logs out from the editor, because the map and then the events must be saved before. `EditorPage` connects it with the painter, the preview and the dialogs.

`useActiveTileset` is the only place that selects a tileset automatically. It does so when the active one does not fit the open tab, and selects none if the project has no matching tileset.

Mutations in `editorApi` invalidate tags, which refetches the affected queries. `assignMapToGroup` is the only optimistic update. All requests, including uploads, use the shared base query, which logs out after status 401 and closes the project after 403.

`createApiBaseQuery` adds the token to each request. On 401, it clears the session and the project selection, which logs the user out. On 403, it clears only the project selection, which leads back to the project list.

## Map editing and autosave

`useMapAutosave` loads the active map, holds it as `draftMap` and is the only place that saves it. `EditorPage` passes the draft to `useMapPainter`, which changes it or hands it to the placement hooks. They get the functions for changing and saving as parameters and never send a map or an event themselves.

```text
getMap response ──▶ draftMap ◀── paint, erase, place object
                        │
                        │ 800 ms without a change
                        ▼
                 PUT /api/maps/{id} (whole map)
                        │
                        │ invalidates the Map tag
                        ▼
                 getMap and listMaps are refetched
```

1. `useMapAutosave` copies the `getMap` response into `draftMap` when the map ID or `updatedAt` changes.
2. Tiles, objects and the map spawn point are changed in `draftMap` only.
3. Each change restarts an 800 ms timer. Then the whole map is sent, including all layers and objects.
4. `MapService.updateMap` validates the map and replaces the stored one. If the map was changed since the version in the request, it answers 409 instead.
5. The refetch returns a new `updatedAt`. The response replaces `draftMap`, unless it is older than the draft: there are unsaved changes, a save is running, or the request was sent before the last save finished.

Only a draft with unsaved changes is sent. `useMapAutosave` remembers the version that was loaded or sent last. Every edit creates a new object, so comparing the two is enough.

Saves of one map never overlap. `saveQueue` keeps only the newest version while a save is running and sends it afterwards. If the map is opened again before that, the pending version is shown.

If saving fails, `saveQueue` keeps the version, also when another map is opened. It tries again after 2, 4, 8, … seconds, at most every 60 seconds. A 4xx answer is not repeated automatically. The top bar shows "Saving…", "Saved" or which map is not saved, with a button to save again. If the editor closes with such a version, for example because the session ended, there is one last attempt.

Every map has a `version`, which the server raises with each change of the content. `useMapAutosave` remembers the stored version that its content is based on, and sends it with each save. The position in a map group does not raise the version, and an update writes only changed columns, so moving a map in its group and saving it do not disturb each other.

After a 409, the draft stays in `saveQueue` and the top bar reports that the map was changed elsewhere. `MapConflictDialog` lets the user keep the own changes, which replaces the other version, or discard them. "Logout", "Close Project", the back button of the browser and opening another project show the dialog instead of leaving while a conflict is open. If the response to a successful save is lost, the repeated save also ends in this dialog, because the server cannot tell the two cases apart.

While the selected map is loading or could not be loaded, `draftMap` is `null`. The canvas shows a loading state or an error with a retry instead of the previous map. Edits that were started on another map, for example ones waiting for a new object type, are ignored.

Not everything goes through the draft:

- **Events** are created, changed and deleted immediately through their own endpoints (`useEventSaves`). Property edits wait 500 ms. A pending edit is sent at once when the event is deselected or its map is left. Failed changes stay in their own `saveQueue`, and the top bar shows them together with the maps. A failed creation is repeated only with "Save again", because the server may have created the event although the response was lost.
- **Object types** are created on the server by `useObjectTypes` when a tile without a matching type is placed as an object.
- **Spawn point and map name** are saved immediately, together with the rest of the draft. A new name is applied to the draft only after the save succeeded. Save responses never replace the draft.

A pending save is sent early when the user leaves the map:

- Whenever `activeMapId` changes, and when the editor unmounts. Deleting a map drops the draft instead.
- Before the editor is left with "Logout" (saving needs the token), "Close Project" or the back and forward buttons of the browser (`useLeaveRequest`). The editor waits at most 5 seconds for the maps and then for the events. If something is still not stored, `LeaveEditorDialog` asks whether to stay or to leave without saving. The end of the session closes the editor without a question.
- When the tab is closed. The browser also asks for confirmation while a change is not stored yet.

The same applies to events.

**Gaps:**

- Undo does not exist.
- The `foreground` layer is saved and shown in the preview, but the editor has no tab to paint it and does not draw it.

## Item actions

An item action is what happens on a single press of a button: an animation of the actor, combined with a behavior. The types and rules are pure functions in `editor:model`, so the editor and the preview get the same result. **Gap:** The animation can be edited, but no item can use it yet, and nothing starts it.

```text
ActionSet ── binding of the actor ──▶ SpriteAction ── facing ──▶ timed steps
    └── behavior ── contact areas by step ID ───────────────────────┘
```

| Part | Owner | Content |
|---|---|---|
| `SpriteAction` (`spriteActions.ts`) | Sprite | Name and one sequence per facing. A step has a stable ID, a duration, an optional body pose and an optional held frame, each with its offset and draw order |
| `ActionSet` (`itemActions.ts`) | Project | The behavior with its settings. Several items can share a set |
| `ActionBinding` | Actor | Which animation of its sprite an actor uses for an action set |

`resolveItemAction` combines them for a facing. Rules:

- **IDs only.** Names, item identity and the old `attack` tag of sprite states have no meaning. A broken link gives a reason (`ItemActionProblem`) and is never replaced by something similar.
- **Origin.** All positions are pixels relative to the upper left corner of the unmirrored base frame of the actor, and can be negative. `contactWorldRect` adds the position of the actor. Areas that only touch at an edge do not overlap (`rectsOverlap`).
- **Art and reach are separate.** The offsets of the pose and the held frame only move the picture. The offset of a flipped pose still has the direction that is shown. The contact area belongs to the action set and refers to the step by its ID.
- **Mirroring.** Left or right can link to the other side (`mirrorOf`) if that side has its own steps. `resolveSpriteAction` reflects the body pose, the held frame and their offsets about the vertical centerline of the base frame, and `resolveItemAction` the contact area. Timing and draw order stay. This happens once, and only here: drawing code follows `mirrorX` of the result. Mirrored states have no effect on actions.
- **Editing.** `ActionEditor` in `editor:sprites` edits the actions in the sprite dialog. `actionDraft.ts` has the rules. It and `StateDetail` build their inspectors from the same parts (`sprites/components/inspector`): direction picker, preview, timeline and duration, in this order and at the same place. Unlinking a side copies the steps with new IDs, so contact areas do not follow. A sheet pick fills the selected step’s empty pose or held art slot. When the slot is occupied, picking a different frame appends a step. The plus button inserts a blank step after the selected one. New steps inherit only the preceding duration. The unlinked copies look the same through `flipBody` and `flip`. Missing directions and missing art are only hints. An empty name or a link to a side without steps blocks saving.
- **Drawing.** `drawActionStep` in `editor:model/actionDrawing.ts` draws a step for the dialogs and the game: the held art behind or in front of the pose, on whole pixels. The art can be larger than the base frame. The game clips it only to the playfield. A step without a pose shows a standing player that looks in the actual facing (`idlePose`): the idle state of the direction, then the first walk frame of the direction, then the plain `idle` state. For "down", the plain state comes before the walk frame, because it faces the front. A mirrored side counts as a state of the direction. Held art without a usable image is left out, and `heldArtProblem` says why.
- **Steps.** A sequence can have any number of steps. There are no fixed phases. A step without a contact area hits nothing.

- **Reach.** `resolveReach` in `editor:preview` decides what an active area reaches, for any actor. It cuts the area into strips along the facing. A strip ends at the first solid tile or object between the front edge of the collision box and the end of the area. The solid object itself is still reached, and so is a passable object in the cell of a wall. Something solid that the actor stands in covers nothing. The nearest object comes first. The result also has the contact points and the open and covered parts of the area.
- **Contacts.** `Strike` reports each object only once per use of the item, with contact tag, damage, direction and point. Solidity decides only what covers other objects. Whether an object reacts depends on its response and not on its collision, so a passable object can react and a solid one can be immune.
- **Reactions.** Each tile of an object group can have `contactReactions` (`editor:model/contactReactions.ts`), stored next to its states in `metadata.tileOverrides`. `resolveObjectTypeStates` adds them to the `ObjectTypeConfig`, so all objects of the tile share them. The tab "Reactions" of the tileset dialog edits them, and `ContactReactionValidation` checks them when the groups are saved.
  - Each contact tag has one response: `ignore`, `damage` or `switch_state` with a state. Tags are compared exactly. A tag that is not listed is ignored, so older objects do not react. Items, slots and names are never compared.
  - `hitPoints` and `defeatStateId` belong to the tile and not to a tag. All damage takes from the same hit points. Without a state, a defeated object is removed.
  - Deleting a state removes it from the reactions: a switch becomes `ignore`, and a defeat removes the object. While states are turned off, the references stay stored but have no effect.

The behavior decides how the actor may move meanwhile. `directional_contact` locks movement and facing until the last step is over. It is the only type.

To extend this:

- **Another behavior**, such as a hook, is a new member of the union `ActionBehavior` with its own settings. Code decides by `type`, never by item, name or slot.
- **Other activations**, such as hold, release, continuous use or toggling, belong next to `behavior` in the `ActionSet`, because the slot only names the item. Today every action starts with a single press, so there is no setting for it.

### Stored item actions

| Part | Location | Content |
|---|---|---|
| Items, action sets | `project.equipment` | An item has a stable ID, a name, an optional menu icon and an optional action set. The `revision` grows with every save |
| Loadout | `loadout` in `project.player_config` | Action bindings of the player sprite, owned item IDs and two starting slots, which can be empty |
| Sprite actions | `actions` in `tileset.metadata` | As in the table above. A mirrored side is stored as a link, without copies of the frames |

- `PUT /api/projects/{id}/player-setup` saves the player configuration and the equipment in one transaction, because they refer to each other. It locks the project and answers 409 if the `revision` in the request is not the stored one.
- `PUT /api/projects/{id}/player-config` keeps the stored loadout if the request has none.
- `ConfigurePlayerDialog` has one draft for the character, the item bindings and the starting equipment (`usePlayerDraft`, rules in `playerDraft.ts`). It uses `player-config` if only values of the character changed, and `player-setup` otherwise. A stored binding may stay broken after a change of the sprite, a new one may not. `useItemPreview` has the shown direction and step, which the preview and the inspector share. The groups of the inspectors (`InspectorGroup`) stay open or closed while the dialog is open (`useGroups`), and a `DraftProblem` names the section, item and group of its field.
- `itemDraft.ts` has the changes of items, action sets and contact areas in this draft. Invalid input never gets into it (`useDraftText`). An area is stored for the side with the steps, so the mirrored side is read-only.
- A new project has no items, and nothing is created for it. `equipment` is `NULL` until the first save, and the API then returns empty lists.
- `EquipmentValidation` and `SpriteActionValidation` check IDs, ranges and references. Sprites must belong to the project (`SpriteReferences`). A mirrored side needs an opposite side with its own steps. Step IDs are unique in the whole sprite, because contact areas name only the step.
- A stored reference can break later, for example when a sprite or an animation is deleted. It can still be saved unchanged, so that it does not block other edits, but a new one is rejected. Nothing replaces it.
- Contact areas of deleted steps stay stored. `deletedContactSteps` in `editor:model/equipment.ts` finds them for repair.
- `itemLinks.ts` in `editor:model` checks the links between items and the player sprite. `itemLosses` compares the sprite before and after a change, and `ImportSpriteDialog` asks before it saves a loss. `itemProblem` finds broken links on load: a missing animation, missing held art or contact areas without a step. They are marked in the menu and in `ConfigurePlayerDialog`. All repairs there are explicit. A missing menu icon is not a broken link, because the item still works.
- The item ID of a pickup does not have to exist in the equipment. Older pickups keep working for the inventory checks.
- Deleting the player sprite removes the whole player configuration including the loadout. The items and action sets stay.

## Preview engine

The engine is in `editor:preview/engine`. It is plain TypeScript and does not use React.

### Start and data from the editor

`usePreviewLauncher` starts the preview when there is an entry point, a player configuration with a sprite and at least one environment tileset. The spawn point of the open map ("Test from here") has priority over the project entry point until it is cleared in the context menu of the map.

`GameOverlay` then loads the images and creates the `GameEngine`. `runtimeTiles.ts` decides where each tile image comes from and which tile size the map has, and `collisionMetadata.ts` creates the hitboxes. Both are pure functions. The engine uses only `editor:model` and its own files, nothing from the dialogs (`editor:assets`, `editor:sprites`). The sprite types and the reading of a sprite from its tileset are therefore in `model/sprite.ts`:

| Data | Source |
|---|---|
| Map | Current `draftMap`, including unsaved changes |
| Events, object types, tilesets, map groups, places of all maps | RTK Query |
| Tile images | Cut out of the composed image without blocked colors and deleted pixels, or loaded per tile for asset imports |
| Tile hitboxes | Group settings and tile overrides of each tileset (`buildTileHitboxMap`) |
| Player sprite | Sprite image after removing the blocked colors |
| Player configuration | Speed, collision box, push duration for all blocks of the project |
| Token | For loading neighboring maps |

If the sprite or the composed image of a tileset cannot be loaded, `GameOverlay` shows an error with "Try again" instead of the game. Single tile images that fail are not drawn.

These values are read once. Later editor changes do not affect a running preview. The engine works on a copy of the map, so gameplay never changes editor data.

If the first tileset has a different tile size than the map, `GameOverlay` uses the tileset's size. **Gap:** Neighboring maps loaded later keep their own size.

### Main loop

`GameEngine.loop` runs once per `requestAnimationFrame`. It calls `update(dt)` and then `render()`. `dt` is limited to 0.1 s. While paused, only rendering continues.

`update` handles the first matching case:

1. **Dialogue open:** `K` shows the next page or closes it. Everything else stands still.
2. **Menu open:** the menu gets all presses. Nothing moves, also no screen transition. Only a player who has not walked yet is animated.
3. **Screen transition active:** advance it.
4. **Pushed block sliding:** move the block and the player behind it by the same distance, also when the key is released. The player shows the push animation, or walks without one. The way is divided into steps of at most 20 ms. In each step, collectibles, touched objects and hazards are checked. A player who respawns, or who meets something that became solid since the start, no longer follows. The block goes on to its target alone, unless it is reset.
5. **Neighboring map loading:** only animate the player.
6. **An action runs** (`ActionRunner`): the player keeps the position and the direction, and all presses are dropped. The time of the action goes on, and collectibles, touched objects and hazards are checked.
7. **Otherwise:** move the player, then check map borders, collectibles, touched objects, the interaction key, the slot buttons and hazards. A press of a slot button in any other case is dropped.

`render` draws the background, objects, player and foreground, followed by the menu, the dialogue, the HUD and the pause overlay. During a screen transition, it draws both maps in the same way. The canvas is 160×144 px, with the top 16 px used by the HUD. `GameOverlay` scales it by whole numbers.

A press of `J` or `L` resolves slot, owned item, action set, binding and direction once. The action keeps this result until it ends, whatever happens to the slots. If a link or the held art of any step is missing, nothing starts. If `K` is pressed in the same tick, only `K` counts. States with the tag "attack" are never used.

What happens to a running action:

| Event | Action |
|---|---|
| Menu, dialogue, sliding block, paused preview | Freezes and then continues as it was captured, also if the slot has another item now |
| Another press of any key | Goes on. The press is dropped |
| Damage that takes health | Ends. Damage while the player is invincible is ignored |
| The player no longer owns the item | Ends before the next tick of the action |
| Respawn, map change, closed preview | Ends |

An ended action has no more hits, and the player can move and use an item in the next tick. Effects that already happened stay. In a tick, the hits of the action come before the damage by hazards, so a target that was reached is hit even if the player is hurt in the same tick.

A reached object changes its state directly (`ObjectTriggers.switchState`), like a listener with a target state, and stops transitions that are still running. Its `emitter` sends the trigger for "On state change" once. A defeated object without a state is removed like a collected one, without a trigger. Being hit is not a touch: it neither collects an object nor starts its interaction.

Controls: `W` `A` `S` `D` to move, `K` to interact, `J` and `L` for the items in slot 1 and 2, `Backspace` for the menu, `Escape` to close. In the menu, `Q` and `E` change the page, `W` `A` `S` `D` or the arrows select, `Enter` confirms, and `1` and `2` put the selected item into a slot. `PauseMenu` handles the presses one after the other, and drops the ones before it opens and after it closes, so they never reach the game. While the preview is open, its canvas has the focus. Otherwise `Enter` would press the Play button behind it. All keys of the engine are in `controls.ts`. `F10` starts and pauses the preview (`usePreviewLauncher`). While a dialog is open, it does not start. If something is missing before it can start, `usePreviewLauncher` also decides the message, which is the same for Play and `F10`. Without a player or its sprite, Play opens the player dialog. If the project has no sprite, that dialog leads to the sprite import and selects the new sprite. The preview then starts after saving (`startsPreview` of the dialog `playerConfig`).

### Classes

| Class | Responsibility |
|---|---|
| `GameEngine` | Loop and order of the steps in a tick, owner of the current map and its objects, sends triggers to the current map, loads the next map and changes to it |
| `interactions` | What the action key does with the object or event in front of the player |
| `ObjectTriggers`, `StateRuns` | How objects react to triggers and to being touched, used or pushed: state changes, resets and the triggers that they send |
| `hazards`, `collectibles` | Which hazard hurts the player or which object is collected in a tick, and the effect on health and inventory |
| `touchContacts` | Which objects the player touches, and which of these contacts are new |
| `mapObjects` | Type, presence and cells of placed objects, shared by the rules |
| `PlayerEntity` | Position, movement, collision with the map, sprite animation (`editor:model/spriteAnimation.ts` finds the state) or the step of an action (`actionStep`). The idle animation plays only until the first movement. After that, a standing player keeps the last frame. While the player walks against a solid object, a cell of the collision layer or a tile with a hitbox, the `push` state of the direction plays. Without one, the walk animation plays. A player who stops pushing stands on the first walk frame of the direction. The border of the map does not count as an obstacle |
| `PlayerState` | Health and inventory. Keys, dungeon maps and compasses belong to a map group, equipment and custom items to the player. `ownedItems` decides what the player has, also for requirements. `equipment` only says which of them are in the slots. Custom items are told apart by their ID |
| `ActionRunner` | Runs one resolved action on the time of the simulation and reports every step that was active in a tick, also in a long frame. It knows neither keys nor the player, so another actor can use it |
| `Strike`, `actionReach` | What a running action reaches, and each target only once |
| `ContactResponses` | What an object does when it is reached, found by contact tag. Keeps the hit points of the placed objects, which start with those of the tile and exist only while the preview runs. A reset restores them. An object in its defeat state takes no damage |
| `ContactCues` | Short pictures for a hit with an effect and for something solid that does not react, and the blinking of a damaged object. Without influence on the game |
| `CombatOverlay` | Optional view for creators ("Show contacts" in the preview): boxes, the authored area of the last use with its reachable and covered parts, and its outcome. Only reads `Strike` and the outcomes, and is not saved |
| `equipmentSlots`, `ItemMenu` | Owned items and the two slots: start, pickup, assignment, use, and what the button of a slot does right now. `ItemMenu` has the selection in the menu, without drawing. In a project without items, it shows demo items (`demoItems`) with slots of their own until the player picks up a real one. They never get into the inventory |
| `InputHandler`, `controls` | Keyboard state, and all keys |
| `PreviewMapLoader` | Loads neighboring maps and caches them. Closing the preview cancels its requests |
| `Camera` | Follows the player within the map borders |
| `CollisionMap` | Hitboxes from tiles and the collision layer |
| `ObjectCollisionMap` | Cells blocked by solid objects, rebuilt when objects change. An object that becomes solid where the player stands does not block until the player has left it (`PlayerEntity.move`). The Collision tab uses the same rules from `editor:model/objectSolidity.ts` |
| `planBlockSlide` | Decides where a pushed block slides to and how long it takes. The block moves only as many cells as the player can follow. The time per tile is `pushDuration` of the player configuration, or 0.15 s without it |
| `TileRenderer`, `AnimatedTileTracker` | Draw tile layers and select animation frames |
| `hud` | From left to right, as in the Zelda games for the Game Boy: the two item slots in brackets, the keys above the rupees, and the hearts, which start in the upper row. Health is always shown as hearts, 10 per row and at most 20, which is also the highest maximum of the player (`MAX_HALF_HEARTS`). The slots show the items that `J` and `L` use, but no demo items. `drawItemIcon` draws their icons, also on the page "Items". The HUD is drawn from values that are read again for every picture. Everything has a fixed place in it (`HUD_REGIONS`), so that no value covers another one. Small keys are shown in a dungeon also without a key |
| `PauseMenu` | Which page of the menu is open, and which page gets a key. Each page has its own controls (`MenuPageControls`). It does not draw anything |
| `WearablesMenu` | Which tunic and boots the player wears, one of each. They are examples without an effect, kept until the preview closes |
| `mapOverview` | What the page "Map" shows for the current map: the layout of its dungeon or world, or the overworld for an area and a map without a group. Without the needed data it returns a reason instead of a guess |
| `pauseMenuDrawing`, `itemsPage`, `wearablesPage`, `mapPage`, `menuShapes` | Draw the frame of the menu with its titles and keys, the pages, and the shapes that the pages share |
| `pixelArt`, `pixelText` | The colors, pictures and letters of the HUD and the menu, drawn at whole pixels. Names with characters that the bitmap font does not have use the font of the browser |
| `DialogueBox` | Text of an object with "Talk": breaks it into lines and pages and draws them |
| `mapCrossing` | When the player leaves the map, and where and whether the next map can be entered |
| `screenTransition` | Start, progress, camera and player position of the slide between two maps |

### Changing maps

When the player walks over a border, the engine asks `/api/map-groups/{id}/neighbors` for the next map. It loads that map and its events with `fetch`, not RTK Query, so it sees the last saved state. Loaded maps are cached with their runtime changes until the preview closes. The border blocks the player without a group, a grid position or a neighbor, and when the entry position on the next map is outside of it or solid. If the player dies while the next map is loading, the crossing is cancelled.

The player respawns at the spawn point of the current map. Without one, it is the position where the player entered the map, or the entry point on the first map (`entrance`). If a hazard or a solid object is there, `respawn.ts` finds the nearest safe cell.

### Solid tiles

`editor:model/tileCollision.ts` holds the rules for the editor and the preview: the setting of the tile comes before the one of its group, then the default of the group. It has one rule for painted tiles and one for tiles that are placed as objects, which are also solid by default if they come from an object tileset. It is also the only place that reads a collision mask and turns it into a hitbox, also for the tileset dialog. The dialog saves 16 rows with 16 cells each. A flat list is still accepted. A saved hitbox comes before the mask. It is saved in pixels of the tile. Older hitboxes of the dialog are in cells of the mask; `savedHitbox` recognizes and converts them when it reads them, so saved data stays as it is.

The Collision tab, the inspector and the preview use the same rules, also for unusual data:

- **A tile in several groups** is solid if any of the groups is solid. The last solid group sets the hitbox.
- **A composed tileset that also has single tiles:** their old solid flag is ignored.

### Triggers and object states

An action can fire a trigger ID. Objects send theirs from the `emitter` when they are touched, used, pushed or change their state. The player touches an object by standing on it or by walking against a solid one. This counts once until the contact ends (`touchContacts.ts`). An object that is touched, used, pushed or triggered runs through its transitions with this condition, one step every 150 ms, until no new state follows (`StateRuns`). An object with "Collect" that starts a transition because of the action key, such as a chest, gives its loot once and stays on the map. Other collectibles disappear. A listener with a target state goes directly to it. Each placed object has its own rules for the transitions of its tile (`transitionRules` in its properties, by transition ID): the condition, and optionally an item of the current map group (`requirement`), which is used up once per run. Without it, nothing changes and no trigger is sent. An object changes only once because of the same event, so trigger cycles end. Runs that are not finished when the map changes go to their last state. Depending on its reset behavior (`objectReset.ts`), an object goes back to how it was placed when the player leaves the map or its map group, or respawns: position, state, loot and all other properties, also if it was collected. Without a reset behavior, changes stay until the preview closes. Leaving a group resets the objects of all its visited maps. The inventory is not reset. **Gap:** Neighbors are always in the same group, so the player cannot leave a group yet. The engine then looks for objects on the current map that listen to it, and changes their state or makes them appear. States and transitions (only from which state to which) are defined per tile in the tileset dialog and stored only in the settings of the tile (`isStateful`, `stateDefs` and `stateTransitions` in `tileOverrides` of its group). `resolveObjectTypes` in `editor:model/objectSolidity.ts` adds them to the `config` of the object types in memory, so placed objects follow every change. The collision of an object with states is the one of its current state. In a state with `absent`, the object is not there: it is not drawn, not solid and cannot be used, but it still receives triggers. A door is an object with states. The object inspector (`ObjectInstanceEditor`) shows the states read-only, with a button that opens the tile in the tileset dialog (`tileIndex` of the dialog `tileset`), and edits the rules. A transition without a rule never starts (`ruledTransitions` in `editor:model/objectTransitions.ts`). It offers only options that have an effect in the preview: an object with states sends on every state change, other objects when they are touched, used or pushed. Saved values that are no longer offered are kept and shown until they are changed. Older objects use the properties `firesTriggerId` and `respondsToTriggerId`, which the engine still supports.

**Gap:** The editor offers settings that the engine does not use:

- Event types: only the interactions `item` and `trigger` have an effect. For example, `warp` and `npc` events do nothing.
- Movement patterns `patrol` and `bounce`, which are only shown if they were saved before

## Known gaps

| Area | Gap | Ticket |
|---|---|---|
| Data | JSON references can point to deleted entities | |
| Assets | Imported files, and files written before a rollback, are never deleted | |
| Assets | The reset script leaves composed tileset images and source images behind | |
| Map editing | Foreground cells cannot be painted | |
| Preview | Several editor settings have no effect | |

**Unclear:**

- Is the asset import API still needed? The UI no longer uses it, and it is the only backend code with tests.
- Migration V3 gave existing tilesets the asset type `environment` in lower case, while the entity expects `ENVIRONMENT`. Tilesets created before V3 may not load. Not tested.
