# Tessera

Tessera is a browser-based 2D tile game editor with a canvas game preview.

## Every ticket

Follow the [TESS workflow](docs/development/workflow.md) from analysis through review.
Read the ticket, comments, epic and project briefing first. The briefing takes precedence.
Run the [required checks](docs/development/testing.md) before handoff.

## Read by task

| Task | Reference |
|---|---|
| Product scope, terminology or feature behavior | [Product and feature guides](docs/product.md) |
| Changes to how systems interact | [Architecture and subsystem references](docs/architecture.md) |
| REST, persistence or files | [Backend](docs/architecture/backend.md), [data model](docs/architecture/data-model.md), [assets](docs/architecture/assets.md) |
| Editor or game runtime | [Frontend](docs/architecture/frontend.md), [preview engine](docs/architecture/preview-engine.md) |
| Local services and environment | [Setup](docs/development/setup.md) |
| Writing tests or measuring performance | [Testing](docs/development/testing.md) |
| Testing the whole application in a browser (`npm run test:e2e`) | [End-to-end tests](docs/development/testing.md#end-to-end-tests) |

Read the relevant feature or subsystem guide before changing its behavior.

## Conventions

- `frontend/design_system.md` is binding for every UI change. Read it first.
- Change the database only through a new Flyway migration in `backend/src/main/resources/db/migration`. Never edit a committed one.
- Tessera is pre-production: support only the current models. When a format changes, convert stored data once in its migration and update readers, writers, fixtures and tests together. Keep an obsolete API or format only on explicit request.
- Authored maps and assets are not disposable. A migration that finds data it cannot convert without loss fails and names it.
- No new dependencies without asking in the ticket.
- Add focused tests for new or changed logic. Frontend tests live in a `__tests__` directory next to the code, backend tests in `backend/src/test/java`.
- English only: code, UI texts, docs, commits.
- Never commit secrets.

## Frontend tests

Vitest shares modules and the DOM across files in each worker by default in this project.
Unmount components, clear DOM changes, restore timers and globals, and release shared images after use.
Add files using `vi.mock` or `vi.doMock` to `isolated` in `frontend/vitest.config.ts`.
An earlier import can otherwise leave consumers bound to the real module.
Also isolate tests that need fresh module state, such as a cold thumbnail cache, when cleanup is unavailable.

## Refactoring

- A refactoring preserves existing behavior, including bugs. Pin the behavior with tests first.
- Do not fix bugs inside a refactoring. Record each one as a separate ticket.

## Local data

Ask for `backend/.env` if missing. Run the following scripts only when explicitly requested.

- `scripts/reset_editor_data.sh` deletes all local projects and imported assets.
- `scripts/snapshot.sh` saves or restores named database and asset snapshots. Restore replaces all current local data.

## Documentation maintenance

Keep each rule in one place and link to it elsewhere.

- Update the product overview when scope, goals or shared concepts change.
- Update the architecture overview when system boundaries, ownership or major data flows change.
- Update the relevant subsystem guide when its technical contracts change.
- Update the relevant feature guide when lasting user-visible rules change.
- Update the design system when reusable UI rules change.

Routine fixes, internal refactors and styling adjustments usually need no documentation edit.
Track work and bugs in Tsumiki. Leave implementation history in Git.
