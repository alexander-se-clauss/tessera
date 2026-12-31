# Frontend

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

## Structure

| Path | Content |
|---|---|
| `frontend/src/app` | Store, router, theme, API base query, route guards |
| `frontend/src/features/auth`, `landing` | Login, registration, landing page |
| `editor:tilesets` | Endpoints and request types for tilesets and source images. Other folders import only from `index.ts` |
| `editor:audio` | Endpoints for uploaded clips, the dialogs "Music & sounds" and "Configure Sounds", and `SoundChoiceField` for settings that can replace a sound of the project. Other folders import only from `index.ts` |
| `editor:pages` | `ProjectsStartPage` and `EditorPage` |
| `editor:hooks` | `useEditorSession` (project data, active map, changing the project and leaving the editor), `useMapAutosave` (draft and saving), `useEventSaves` (saving events), `useMapPainter` (routes the input of the map area to the tile tools and the placement), `useObjectPlacement`, `useEnemyPlacement`, `useNpcPlacement`, `useEventPlacement` and `useSpawnPoint` (place, select and change objects, enemies, NPCs, events and the "Test from here" cell), `useObjectTypes` (list of object types, creates missing ones), `useSameView` (keeps late answers from changing the selection on another map, phase or tab), `usePhaseMap` (shows the draft in the selected story phase and stores changes there), `useCanvasGestures` (brush strokes and dragged areas, without knowledge of the map), `useCanvasViewport` (zoom and pan), `usePreviewLauncher` (start, pause and stop the preview), `useLeaveRequest` (saves or asks before the editor is left), `useEditorDialogs` (open dialogs) |
| `editor:components`, `groups` | Editor layout, map area, inspector, dialogs, group editor. `MapCellGrid` holds the hovered cell and handles the mouse for all cells. It looks up the content of each cell in an index by position (`model/mapCells.ts`), so that hovering and painting render only the affected cells. `EditorDialogs` renders all dialogs of the editor and sends their changes to the API. `actor-settings` has the controls that the dialogs for the player and the enemies share |
| `editor:assets`, `sprites` | Tileset import and editing, sprite import |
| `editor:model` | Editor types, slices and helper functions. `mapEdits.ts` holds the pure map changes and `mapTools.ts` what the brush and the eraser do on each tab. `useMapPainter` uses both. `placement.ts` builds the requests for new object types and events. `tileSlots.ts` converts between slots and tile indexes and finds the reference and settings of a tile in its group. `tileCollision.ts` holds the rules for solid tiles |
| `editor:preview` | `GameOverlay` and the engine |
| `editor:enemies` | Palette, map layer and inspector settings for placed enemies |
| `editor:npcs` | The same for placed NPCs. The rules that enemies and NPCs share are in `model/placements.ts` and `hooks/usePlacements.ts` |
| `editor:objects`, `events` | Settings of a placed object and of an event in the inspector. Other folders import only from their `index.ts`. `InspectorPanel` decides what is selected; `useMapAutosave` and `useEventSaves` save the changes |

**Tilesets** are split into three layers. Each one imports only from the ones above it:

1. `model/tileset.ts` has the domain types, and `tileSlots.ts` and `tileCollision.ts` the rules. They use neither React nor requests. `model/types.ts` exports the types again.
2. `editor:tilesets` has the requests. `tilesetApi.ts` adds its endpoints to `editorApi`, so there is one cache. `editorApi.ts` must not import from here.
3. `editor:assets`, `sprites`, `hooks` and `components` use the hooks. Code without React, such as `TilesetPersistence`, imports only types from `editor:tilesets` and gets the requests as parameters.

## Import rules

`npm run check:imports` checks what the modules in `frontend/src` load at runtime, without tests. It is part of `npm run lint` and prints the import path of each problem.

- **No cycles.** Modules must not load each other, not even through others.
- **The editor model loads no UI code**, directly or through other modules. The model is each `model` directory in `frontend/src/features/editor`. UI code is a `.tsx` file, a module in a `components`, `hooks` or `pages` directory, or a package of React, Redux for React, React Router, MUI or Emotion, including the React part of RTK Query.

`import type { A }` is always allowed, because nothing is left of it at runtime. `import { type A }` still loads the module and counts. There are no exceptions. The rules are in `frontend/scripts/importRules.ts`.

## Routes

Defined in `frontend/src/app/router.tsx`. `app/routes.tsx` puts them into a data router, which `useBlocker` needs:

| Path | Page | Guard |
|---|---|---|
| `/` | Landing page | Only when logged out |
| `/login`, `/register` | Authentication | Only when logged out |
| `/projects` | Project selection | Logged in |
| `/dashboard` | Editor | Logged in, and a project is active |

Unknown paths redirect to `/`. The active project is not part of the URL, so reloading the editor leads back to `/projects`.

## State

| State | Location | Survives a reload |
|---|---|---|
| Session: token, user, status | `authSlice` | Token only, in `localStorage` |
| Selection: project, map, story phase, group, tileset, tab, tile, cell, event, object, enemy, NPC | `editorSlice` | No |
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

See [HUD settings](../features/hud-and-menus.md).
