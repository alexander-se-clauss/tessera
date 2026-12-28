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
3. `EditorController`, or `TilesetController` for tilesets with their tiles and tile groups, validates the request body and passes the username to a service.
4. `ProjectService` handles projects, `MapService` handles maps, and `MapGroupService` handles map groups, including the group of a map. `TilesetService` handles tilesets and tile groups. `TilesetGroups` computes the changed groups, without access to the database or to images. `TilesetComposer` changes the image and the slots of a tileset in memory, while `TilesetService` loads and stores them. `MapEventService` handles map events and `ObjectTypeService` handles object types. `EnemyTypeService` handles enemy types. `AssetImportService` handles the asset import endpoints. Their public methods are transactional.
5. `EditorMapper` turns entities into the response records in `EditorDtos`. The requests and other responses of the tileset endpoints are in `TilesetDtos`. `TilesetResponse` stays in `EditorDtos`, because the asset import returns it too.

Tokens are signed with HS256 and expire after 8 hours (`app.jwt.expiration`). There is no refresh or revocation. All accounts get the role `USER`, and no endpoint checks roles.

## Ownership checks

Every project has one owner. `EditorAccessService` loads an entity by ID and compares the owner of its project with the username:

- The entity does not exist: `NotFoundException`, status 404.
- It belongs to another user: `AccessDeniedException`, status 403.

There is no central enforcement. Each service method must call the matching `requireOwned...` method itself. References inside a request, such as the tilesets used by map cells, are also checked to belong to the same project.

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
