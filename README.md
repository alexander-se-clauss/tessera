# Tessera

A browser-based tile map editor for 2D games. Create projects, import tilesets, paint maps, place objects, enemies and events, configure a player, and preview the result in a built-in canvas game engine.

## Quick start

Follow the [local setup guide](docs/development/setup.md) to configure the environment,
start PostgreSQL and the backend, then launch the editor with Vite.
Open [localhost:5173](http://localhost:5173) and register or sign in.

Try the [practice room](docs/practice-room/README.md) to build a playable example, or the [village adventure](docs/adventure/README.md) for a small game from start to victory.
See [items and controls](docs/features/items.md#items-and-controls) for the keyboard layout.

## End-to-end tests

With Docker running, start an isolated copy of Tessera and test it in a browser. Your local projects are not used.

```bash
cd frontend
npm ci
npm run test:e2e
```

See [end-to-end tests](docs/development/testing.md#end-to-end-tests) for details.

## Documentation

- [Product, workflow and features](docs/product.md)
- [Architecture and source directories](docs/architecture.md)
- [Design system](frontend/design_system.md)
- [Contributor instructions](AGENTS.md) and [checks](docs/development/testing.md)

## Stack

**Backend** (`tessera.tile.backend`) — Spring Boot REST API
- Spring Security + OAuth2 resource server (JWT)
- Spring Data JPA + Flyway
- Multipart asset upload and tile extraction pipeline

**Frontend** — React + Vite SPA
- MUI 9 for UI components
- Redux Toolkit + RTK Query for state and API
- React Router 7
- Vitest for unit tests, Playwright for end-to-end tests
