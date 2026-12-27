# Architecture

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

## Ownership and data flow

The editor owns drafts and editing tools. RTK Query coordinates requests and cached server data.
The API checks ownership and validates writes. PostgreSQL holds project records, JSON settings
and some image data. The asset service also manages files on disk.

The backend package `editor.tileset` owns the tileset endpoints, service and helpers.
It imports shared repositories, access checks and mapping from `editor`.
The parent package has no dependency on `editor.tileset`.

The preview launcher assembles the starting map, player and related resources.
The engine owns simulation state for the session and requests neighboring maps as needed.
Shared editor models resolve tile settings for both editing and play.

## Technical references

| Area | Read for |
|---|---|
| [Backend](architecture/backend.md) | Request flow, authorization and errors |
| [Data model](architecture/data-model.md) | Relationships, JSON references and migrations |
| [Assets](architecture/assets.md) | Image composition, storage and cleanup |
| [Frontend](architecture/frontend.md) | Routes, dependencies and state |
| [Preview engine](architecture/preview-engine.md) | Startup, simulation and rendering |

See the [product guide](product.md) for individual features and the [setup guide](development/setup.md) for local services.

Path prefixes in the guides:

- `backend:` is `backend/src/main/java/tessera/tile/backend/`
- `editor:` is `frontend/src/features/editor/`

## Directory map

| Path | Content |
|---|---|
| `backend/src/main/java/tessera/tile/backend/auth`, `security` | Login, registration, JWT, security configuration |
| `backend/src/main/java/tessera/tile/backend/editor` | Editor REST API, services, repositories, DTOs; JPA entities in `model/` |
| `backend/src/main/java/tessera/tile/backend/assets` | Asset storage configuration |
| `backend/src/main/java/tessera/tile/backend/common`, `config` | Exception handling, Flyway setup |
| `backend/src/main/resources/db/migration` | Flyway migrations |
| `frontend/src/app` | Store, router, theme, API base query, app shell |
| `frontend/src/features/auth`, `landing` | Login and registration, public landing page |
| `frontend/src/features/editor` | The editor: pages, components, map painting, API slice |
| `frontend/src/features/editor/assets`, `sprites` | Tileset and sprite import |
| `frontend/src/features/editor/events`, `objects`, `enemies`, `npcs` | Editing what is placed on a map |
| `frontend/src/features/editor/preview/engine` | The game engine |
