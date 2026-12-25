# Tessera

Tessera is a browser-based 2D tile game editor with a built-in canvas game engine for previewing games. See `README.md` for the feature list. Read `docs/architecture.md` before changing how parts work together, and update it when they change.

## Stack

- `backend/`: Java 21, Spring Boot 4, PostgreSQL 17, Flyway, JWT auth. Java 21 is the build target; the Docker images use JDK 25.
- `frontend/`: React 19, TypeScript, MUI 9, Redux Toolkit with RTK Query, Vite, Vitest.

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
| `frontend/src/features/editor/preview/engine` | The game engine |
| `scripts/reset_editor_data.sh` | Deletes ALL local projects and imported assets. Run it only when explicitly asked. |
| `scripts/snapshot.sh` | Saves and restores the local database and `data/assets` as named snapshots. `restore` replaces ALL current local data. Run it only when explicitly asked. |

## Run locally

Requires Docker and Node.js with npm. Run each block from the repo root.

`backend/.env` is git-ignored and must exist. It defines `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `APP_JWT_SECRET`, `APP_CORS_ALLOWED_ORIGIN`, `APP_BOOTSTRAP_USERNAME` and `APP_BOOTSTRAP_PASSWORD`. If it is missing, ask for it. The backend command below expects the database settings to match the defaults in `backend/src/main/resources/application.properties`.

Database:

```bash
docker compose up -d postgres
```

Backend on `http://localhost:8080`, no local Maven needed. It is ready when `curl -fs http://localhost:8080/actuator/health` answers `{"status":"UP"}`:

```bash
docker run --rm -p 127.0.0.1:8080:8080 --env-file backend/.env \
  --add-host=host.docker.internal:host-gateway \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://host.docker.internal:5432/tile \
  -v "$PWD/backend":/app -v tessera-m2:/root/.m2 -w /app \
  maven:3.9.11-eclipse-temurin-25 mvn spring-boot:run
```

Frontend on `http://localhost:5173`, proxies `/api` and `/assets` to the backend:

```bash
cd frontend
npm ci
npm run dev
```

## Checks

Run these before handing work over.

Frontend, in `frontend/`:

```bash
npm run lint && npm test && npm run build
```

Backend, from the repo root (needs Docker):

```bash
docker run --rm -v "$PWD/backend":/app -v tessera-m2:/root/.m2 -w /app maven:3.9.11-eclipse-temurin-25 mvn -B verify
```

This skips the tests that need PostgreSQL. After changing queries, entities or migrations, run them too by giving Maven access to Docker:

```bash
docker run --rm -v "$PWD/backend":/app -v tessera-m2:/root/.m2 -w /app \
  -v /var/run/docker.sock:/var/run/docker.sock -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal \
  maven:3.9.11-eclipse-temurin-25 mvn -B verify
```

If a check fails, compare with `main`. Do not add new failures. Report failures that already exist on `main` in the handoff comment.

## Frontend tests

Test a rule at the lowest layer that can show it. Add a test at a higher layer only for what that layer adds.

| Layer | Use it for | Example in `frontend/src/features/editor` |
|---|---|---|
| Model | Calculations, validation and state machines, with all their edge cases | `model/__tests__/saveQueue.test.ts`: retry delays, newest version wins |
| Hook | State, effects and timing that need React, but no editor | `hooks/__tests__/useMapAutosave.test.ts`: delay, flush, late answers |
| Component | What one component shows and reports for its props | `components/__tests__/MapCellGrid.test.tsx` |
| Workflow | The user's way through the real editor, up to the request that stores the result | `__tests__/mapAutosave.test.ts`: a painted tile is stored when the map is left |

- **Where does a regression test go?** Where the bug was. A wrong frame order is a model test. A frame that is correct in the model but missing in the request is a workflow test. Name it with the ticket key, e.g. `TESS-54: ...`.
- **Overlap is wanted** when a workflow proves that the parts are connected: one normal case, and each failure the user can see. It is not wanted when a workflow repeats the edge cases of a model or hook with the same connection.
- **Assert behavior**: stored data, visible texts, enabled actions. Find controls by role, accessible name or an existing `data-testid`, not by size, sibling order or icon. Assert an exact list of requests only if the order or the number of requests is the requirement.
- **Removing or moving a test**: name in the pull request, for each one, the test that still fails when the behavior breaks. If there is none, explain why the test checked no required behavior. Break the production code locally to verify this when in doubt. Do not remove a test with a ticket key unless its scenario is still tested. There is no quota.
- **Measuring**: run `npm test` three times on an otherwise idle machine and compare the median with `main` on the same machine. For times per test, add `-- --reporter=json --outputFile=<file>`.

## Conventions

- `frontend/design_system.md` is binding for every UI change. Read it first.
- Change the database only through a new Flyway migration in `backend/src/main/resources/db/migration`. Never edit a committed one.
- No new dependencies without asking in the ticket.
- Add focused tests for new or changed logic. Frontend tests live in a `__tests__` directory next to the code, backend tests in `backend/src/test/java`.
- English only: code, UI texts, docs, commits.
- Never commit secrets.

## Refactoring

- A refactoring preserves existing behavior, including bugs. Pin the behavior with tests first.
- Do not fix bugs inside a refactoring. Record each one as a separate ticket.

## Tickets and git

Work is planned in Tsumiki, project `TESS`. The project briefing there is authoritative if it differs from this file; report the difference in the ticket.

1. Read the whole ticket, its comments, its epic and the project briefing. Set it to `ANALYSIS` and comment your plan.
2. If a wrong guess would be expensive, ask in a comment, assign the ticket to a human and stop.
3. Set it to `IN_PROGRESS` and do exactly the ticket. Follow-up work becomes a new ticket.
4. Branch from an up-to-date `main`, named like `tess-42-short-slug`. Never commit to `main`.
5. Run the checks, then commit with the ticket key (`TESS-42 Add layer opacity`), push and open a pull request against `main`.
6. Comment the PR link, what changed and the check results on the ticket. Set it to `REVIEW` and assign it to Alex. Never set a ticket to `DONE`.
