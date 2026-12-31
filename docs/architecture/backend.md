# Backend

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

## Packages

| Package | Responsibility |
|---|---|
| `auth` | Registration, login, current user, `UserAccount`, bootstrap user created at startup |
| `security` | Security filter chain, JWT creation and validation, CORS |
| `editor` | REST API, services, repositories and DTOs for everything inside a project |
| `editor.tileset` | Tileset endpoints, DTOs specific to them, service, composition and sprite validation |
| `editor.audio` | Music and effects of a project: endpoints, service, format detection and files |
| `editor.model` | JPA entities, records stored as JSON, and their converters |
| `assets` | Asset base path and the `/assets/**` resource handler |
| `common` | `ApiExceptionHandler`, `NotFoundException` |
| `config` | Flyway setup |

## Request flow

1. `JwtAuthenticationFilter` reads the `Authorization: Bearer` header. For a valid token, it sets the username and role from the token without a database lookup. An invalid token is ignored, so the request continues as anonymous.
2. `SecurityConfig` allows login, registration, logout and `/actuator/health` without a token. `/assets/**` has [its own rule](assets.md). Everything else needs authentication. There are no server sessions. The health endpoint includes the database and shows no details.
3. `MapController` for maps, `TilesetController` for tilesets with their tiles and tile groups, or `EditorController` for the rest validates the request body and passes the username to a service.
4. `ProjectService` handles projects, `MapService` handles maps, and `MapGroupService` handles map groups, including the group of a map. `TilesetService` handles tilesets and tile groups. `TilesetGroups` computes the changed groups, without access to the database or to images. `TilesetComposer` changes the image and the slots of a tileset in memory, while `TilesetService` loads and stores them. `MapEventService` handles map events and `ObjectTypeService` handles object types. `EnemyTypeService` handles enemy types. Their public methods are transactional.
5. `EditorMapper` turns entities into the response records in `EditorDtos`. The requests and other responses of the tileset endpoints are in `TilesetDtos`. `TilesetResponse` is in `EditorDtos`. Those of maps are in `MapDtos`.

Tokens are signed with HS256 and expire after 8 hours (`app.jwt.expiration`). There is no refresh or revocation. All accounts get the role `USER`, and no endpoint checks roles.

## Ownership checks

Every project has one owner. `EditorAccessService` loads an entity by ID and compares the owner of its project with the username:

- The entity does not exist: `NotFoundException`, status 404.
- It belongs to another user: `AccessDeniedException`, status 403.

There is no central enforcement. Each service method must call the matching `requireOwned...` method itself. References inside a request, such as the tilesets used by map cells, are also checked to belong to the same project.

## Request contract

- A field that a request record does not have is ignored, in the body and in its nested records.
- A list or setting whose absence would silently change stored data is required, and `null` is not enough. The answer is 400 with its name. A map update needs `layers`, `objects`, `enemies`, `npcs` and `phases`, and an event needs `properties`. An optional field has a documented meaning when it is missing: `PUT /api/projects/{id}/player-config` without `loadout` keeps the stored one, because the dialog sends it only together with the equipment.
- Free-form JSON (`properties` of objects and events, `config` of object types, `metadata` of tilesets) is stored with fields that the backend does not know. The `config` of an object type keeps only known ones.
- A field that was removed from this JSON and would change the game if it were ignored is rejected with 400 (`ObsoleteFields`). Otherwise, a browser tab from before an update would lose for example the price of an answer without a message. `null` is accepted. When you remove such a field, convert the stored data in a migration and add the field to the check of its owner.

| Owner | Rejected |
|---|---|
| Placed object, in every story phase | `transitionRules`, `currentState`, `visible`, `firesTriggerId`, `respondsToTriggerId`, the interaction `toggle_state`, `triggerId` of the interactions `collect` and `talk`, the movements `patrol` and `bounce` |
| Event | `firesTriggerId`, and `interaction` of a warp or checkpoint |
| Step or answer of a dialog | `requires`, `cost` |
| Object type | `isStateful`, `stateDefs`, `stateTransitions`, which belong to the tile |
| Sprite | `flip` of a frame of a state, `held` of a step of an action |

A map, the equipment and the story are saved with the version or revision that the change is based on. An outdated one answers 409.

## Contract with the frontend

The records of the backend and the types of the frontend are written by hand. For loading and saving a map, both are checked with the same JSON files in `backend/src/test/resources/contracts/map`:

| File | Content |
|---|---|
| `load.json`, `save.json` | Every field has a value |
| `load-minimal.json` | Every field that can be null is null |
| `save-minimal.json` | The optional fields are missing, and `spawnPoint` is null |

- `MapContractTest` sends and reads them over HTTP. It fails if a record has a field that the file does not have, or the other way round.
- `editor:maps/__tests__/mapContract.test.ts` compares them with objects of the frontend types. `npm run build` fails if a type and its object have different fields, and `npm test` if the object and the file differ.

To change a field, change the files, the record and the type together. A new optional field belongs in the full files, and a nullable one also as null in `load-minimal.json`. The keys of free-form JSON (`properties`, and `fields` of a phase) are only examples and are not compared with the types.

To add another request or domain, put its files in `contracts/<domain>` and check them with one test on each side, like the maps.

## Error handling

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
