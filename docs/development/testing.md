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
- **Measuring**: see [elapsed and summed time](#elapsed-and-summed-time).

## Tests in a pull request

The [layers and rules above](#frontend-tests) say where a test belongs. The pull request says why its new tests are needed, so that a reviewer does not have to find out. Changed logic needs [focused tests](../../AGENTS.md#conventions), but there is no number to reach, and existing tests count.

State for new or changed tests, in a line or two each:

- **Failure:** what breaks in the product if only this test fails. If another test fails for the same defect, say what this one adds.
- **Layer:** why a lower one cannot show it. Not needed for a model test.
- **Cost:** the change of the number of tests, and of the time if you add workflow, browser or end-to-end tests. A new one of these needs a reason, such as a connection, a request or a rendered size that nothing cheaper checks.

**Refactorings** usually need no new tests. Name the existing ones that pin the behavior. When in doubt, break the code temporarily and check that they fail. Add a test only for a gap, and before the change.

**Reviewers** can ask of each case in a workflow or in `test.each`: which defect fails here, but not in the others?

- *Connection:* the case goes through another component, request or error path. Keep it.
- *Permutation:* only the input differs, and the same code decides. One case is enough here, and the others belong in the model or hook test.

### Elapsed and summed time

Vitest ends with a line like this:

```
Duration  50.14s (transform 14.94s, setup 0ms, import 32.34s, tests 413.31s, environment 34.93s)
```

- **Elapsed**, the first number, is how long you wait. It depends on the machine, the number of workers and the slowest file.
- **Summed**, `tests`, is the time of all tests added up over the parallel workers. It shows what a test costs, also if the elapsed time hides it in a free worker.

Compare elapsed with elapsed and summed with summed, on the same machine: run the suite three times on an otherwise idle machine, and take the medians of the branch and of `main`. Differences within the spread of the runs mean nothing. In CI, compare the longest job and the sum of all jobs in the same way.

For the summed time per file in milliseconds, in `frontend/`:

```bash
npm test -- --reporter=json --outputFile=/tmp/tests.json
jq -r '.testResults[] | [([.assertionResults[].duration // 0] | add // 0 | round), .name] | @tsv' /tmp/tests.json | sort -rn | head
```

### Examples

**A refactoring** (TESS-536 moves the placement of sprite pictures into another module):

> No new tests. Seven temporary defects in the moved functions, such as a part that is not mirrored, were each found by the existing tests, before and after the move. Count and time are unchanged.

**A feature that needs a browser** (TESS-520 makes the tile dialogs wider):

> - Failure: on a wide screen, the Inspector does not grow, or the dialog overflows or hides its close button on a laptop.
> - Layer: the widths come from CSS `clamp()` and the grid. The unit tests have no layout, so they cannot show it.
> - Cost: 2 browser tests, 18 s summed. `npm test` is unchanged.

A reviewer can ask here why there are two. Both menu entries open the same dialog with the same two layouts, so the second entry is a permutation for the widths. One would be enough, unless the entries get different layouts.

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
