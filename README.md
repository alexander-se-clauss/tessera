# Tile Map Editor

A browser-based tile map editor for 2D games. Create projects, import tilesets, paint maps, place objects and events, configure a player, and preview the result in a built-in canvas game engine.

## Versions

| Layer | Version |
|---|---|
| Java | `21` compilation target, `25` in Docker |
| Node.js | `24.11.1` (see `.nvmrc`) |
| Spring Boot | `4.0.6` |
| PostgreSQL | `17` |
| React | `19` |
| TypeScript | `6` |
| Vite | `8` |

## Stack

**Backend** (`tessera.tile.backend`) — Spring Boot REST API
- Spring Security + OAuth2 resource server (JWT)
- Spring Data JPA + Flyway (15 migrations)
- Multipart asset upload and tile extraction pipeline

**Frontend** — React + Vite SPA
- MUI 9 for UI components
- Redux Toolkit + RTK Query for state and API
- React Router 7
- Vitest for unit tests

See [docs/architecture.md](docs/architecture.md) for how the parts work together.

## Features

**Editor**
- Projects with create / load / delete
- Maps with configurable dimensions and tile layers (stored as JSON)
- Map groups — arrange maps on an overworld grid with neighbor traversal
- Tile import: choose an image → select regions → assign them to tile groups → edit pixels, collision and animation
- Tileset group organizer for categorizing tiles
- Object types with custom sprites and collision data
- Map events placed on tiles (triggers, transitions)
- Player configurator: sprite selection, collision box, movement speed, mirror movements
- Player menu configurator: own icons and display options for the HUD
- Items with their own actions, contact areas and damage, and objects that react to them

**In-browser game preview** (canvas, 160×144 viewport)
- Camera tracking, tile renderer, animated tile support
- Player entity with movement and collision
- Object collision map
- HUD and menu renderer
- Screen transitions between connected maps
- Two item slots, an item menu and an optional view of all contacts

## Items and controls

A new project has no items. You define them in the editor:

1. **Assets → Import Sprite…**: add your own action to the sprite, with steps for each direction and optional held art.
2. **Player → Configure player… → Items & Actions**: create an item, choose its action and animation, and set the contact areas, the contact tag and the damage.
3. **Starting Equipment**: choose the owned items and assign them to the slots J and L.
4. **Assets → Import Tiles…**: select a tile of an object tileset and set how it reacts to a contact tag.

| Key in the preview | Effect |
|---|---|
| W, A, S, D | Walk |
| J, L | Use the item in this slot |
| K | Interact |
| Backspace | Open and close the menu |
| Q, E in the menu | Change the page: items, wearables, map |
| W, A, S, D or arrow keys in the menu | Select an item or a wearable |
| Enter in the menu | Wear the selected tunic or boots |
| 1, 2 in the menu | Put the selected item into slot J or L |

The [practice room](docs/practice-room/README.md) is a complete example with a sword and a hammer. You can build it step by step from an empty project.

## Start

Use Docker Desktop with Compose v2 and Node.js 24.11.1 with npm. With nvm, run
`nvm install` from the repository root to select the pinned version.
Start each terminal in the repository root.

### 1. Configure the environment and start PostgreSQL

On a fresh clone, create the ignored local configuration file.

```bash
cp backend/.env.example backend/.env
```

Replace the placeholder passwords and set `APP_JWT_SECRET` before starting. Use the same
password for `POSTGRES_PASSWORD` and `SPRING_DATASOURCE_PASSWORD`. Generate
a separate secret with `openssl rand -hex 32`. Use plain alphanumeric values
so Docker and the shell interpret them consistently. Keep `backend/.env` private.

```bash
docker compose up -d --wait postgres
```

Compose uses port 5432 and the container name `tile-postgres`. PostgreSQL
applies the credentials only when initializing an empty data volume.

#### Upgrades and JWT secret rotation

The backend refuses to start if `APP_JWT_SECRET` is missing or blank. If you
used the old shared default, generate a new secret before upgrading and set it
in `backend/.env` or your deployment's secret store. Keep an existing private
secret unchanged to preserve active sessions.

To rotate the secret, generate a fresh value with `openssl rand -hex 32`,
update all backend instances together and restart them. Tokens signed with
the previous secret will fail verification. Users must sign in again.

#### Optional bootstrap account

To create a local account at startup, set both `APP_BOOTSTRAP_USERNAME` and
`APP_BOOTSTRAP_PASSWORD` in `backend/.env` before starting the backend. Use a
unique password. If either setting is missing or blank, startup skips account
creation. You can clear both settings after the first successful login.

On upgrade, check for the former default account (`testuser`) and any old
bootstrap settings in your deployment. Remove unused settings and reset the
password of any account that used the shared credentials through your account
administration process. Changing or clearing these settings never updates or
removes an existing account.

### 2. Start the backend

Run Maven in Docker. The URL override lets the container reach PostgreSQL
through the host. Leave this terminal running.

```bash
docker run --rm -p 127.0.0.1:8080:8080 --env-file backend/.env \
  --add-host=host.docker.internal:host-gateway \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://host.docker.internal:5432/tile \
  -v "$PWD/backend":/app -v tessera-m2:/root/.m2 -w /app \
  maven:3.9.11-eclipse-temurin-25 mvn spring-boot:run
```

Alternatively, with JDK 21 and Maven 3.9.11 installed locally, export the
settings in a subshell. Compose supplies the file only to PostgreSQL.

```bash
(
  cd backend || exit 1
  set -a
  . ./.env
  set +a
  mvn spring-boot:run
)
```

For an IDE run, set the working directory to `backend/` and load
`backend/.env` into the run configuration's environment. Flyway reads
migrations from both `src/main/resources/db/migration` and the classpath.

### 3. Start the frontend and verify sign-in

Wait until `curl -fs http://localhost:8080/actuator/health` answers `{"status":"UP"}`. Then, in another
terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open [the editor](http://localhost:5173) and register or sign in with an
existing account. If you enabled bootstrap, use the credentials you configured.
Vite proxies `/api` and `/assets` to `http://localhost:8080`.
