# Testing

## Checks

Run these before handing work over.

Frontend, in `frontend/`:

```bash
npm run lint && npm test && npm run build
```

After changing the theme, a field or a layout with fields, also run the [browser tests](#browser-tests).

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

Migration tests start with `MigrationDatabase.at("<version>")`, which copies a database that was migrated once per run.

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
- **Many failures at once in CI**: look for a test that timed out first. It goes on in the background and breaks React's `act` for all later files of the same shared worker, so the other failures are only its consequences.
- **Measuring**: run `npm test` three times on an otherwise idle machine and compare the median with `main` on the same machine. For times per test, add `-- --reporter=json --outputFile=<file>`.

## End-to-end tests

`npm run test:e2e`, in `frontend/`, runs [Playwright](https://playwright.dev) tests of the whole application: frontend, backend and database. It needs Docker and installs Chromium on the first run. The first build of the backend takes a few minutes.

- The tests are in `frontend/e2e`. Import `test` and `expect` from `./test.ts`, which adds the errors of the console to a failed test.
- Each run starts with an empty database and without assets, and with the account in `user.ts`. `environment.ts` starts `docker-compose.e2e.yml` and the frontend, and removes everything afterwards.
- The environment has its own containers and free ports, and keeps its data only in memory. It can run next to the normal local environment and in several checkouts at once, but only once per checkout.
- Run some of the tests with `npm run test:e2e -- login`.
- A failed test leaves its trace, screenshot and console errors in `frontend/e2e-results`. The output names the command that opens the trace.
- Never use `scripts/reset_editor_data.sh` for tests. It deletes the normal local data.

## Browser tests

`npm run test:browser`, in `frontend/`, checks what only a browser can show: rendered sizes, alignment, clipping, focus and states. It needs an installed Chrome. Set `CHROME_PATH` if it is not in the usual place.

- The tests are in `frontend/browser-tests`. They open the real app with the backend in memory from the editor tests, so they need no services and change no data.
- Add a screen with new fields to the list in `fields.test.ts`.
- `dialogs.test.ts` builds dialogs in the editor, reloads the page and plays them. `story.test.ts` does the same with a [story in three phases](../adventure/story.md). Their common steps are in `steps.ts`.
- With `BROWSER_TEST_SCREENSHOTS=<directory>`, they save a picture of every screen.
