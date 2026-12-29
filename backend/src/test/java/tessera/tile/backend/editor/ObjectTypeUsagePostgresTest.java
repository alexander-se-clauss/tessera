package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.editor.EditorDtos.LayerRequest;
import tessera.tile.backend.editor.EditorDtos.MapCreateRequest;
import tessera.tile.backend.editor.EditorDtos.MapObjectRequest;
import tessera.tile.backend.editor.EditorDtos.MapResponse;
import tessera.tile.backend.editor.EditorDtos.MapUpdateRequest;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeRequest;
import tessera.tile.backend.editor.EditorDtos.TileCellRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;
import tessera.tile.backend.editor.model.MapObjectData;

/** Two maps share an object type and its states. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class ObjectTypeUsagePostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private TilesetService tilesets;
    @Autowired private ObjectTypeService types;
    @Autowired private MapService maps;
    @Autowired private JdbcTemplate jdbc;

    private long projectId;
    private long tilesetId;
    private UUID typeId;
    private MapResponse town;
    private MapResponse cave;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @BeforeEach
    void setUp() {
        jdbc.update("TRUNCATE user_account CASCADE");
        long userId = insert("INSERT INTO user_account (username, password_hash, role) VALUES ('alex', '-', 'USER') RETURNING id");
        projectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Project') RETURNING id", userId);
        tilesetId = createTileset();
        typeId = createType("Crate");
        town = createMap("Town");
        cave = createMap("Cave");
    }

    @Test
    void bothRoutesKeepPlacedTypesAndTheMapsStaySaveable() {
        for (ThrowingCallable deletion : List.<ThrowingCallable>of(
                () -> types.deleteObjectType(typeId, "alex"),
                () -> tilesets.deleteTileset(tilesetId, "alex"))) {
            assertThatThrownBy(deletion).isInstanceOfSatisfying(ResponseStatusException.class, error -> {
                assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
                assertThat(error.getReason()).contains("\"Crate\"", "Cave, Town");
            });
            for (MapResponse map : List.of(town, cave)) {
                assertThat(save(map, map.objects()).objects()).isEqualTo(map.objects());
                assertThat(maps.getMap(map.id(), "alex").objects()).isEqualTo(map.objects());
            }
        }
    }

    @Test
    void typesCanBeDeletedOnceNoMapUsesThem() {
        UUID unused = createType("Barrel");
        types.deleteObjectType(unused, "alex");
        assertThat(types.listObjectTypes(projectId, null, "alex")).extracting(type -> type.id()).containsExactly(typeId);

        save(town, List.of());
        assertThatThrownBy(() -> tilesets.deleteTileset(tilesetId, "alex")).hasMessageContaining("Cave");
        save(cave, List.of());
        tilesets.deleteTileset(tilesetId, "alex");
        assertThat(types.listObjectTypes(projectId, null, "alex")).isEmpty();
    }

    @ParameterizedTest
    @MethodSource("referencesToStateB")
    void statesInUseCannotBeRemoved(Map<String, Object> properties) {
        changeStates(state("a", "Closed"), state("b", "Open"), state("c", "Broken"));
        place(town, Map.of("currentState", "a"));
        place(cave, properties);

        assertThatThrownBy(() -> changeStates(state("a", "Closed"), state("c", "Broken")))
                .isInstanceOfSatisfying(ResponseStatusException.class, error -> {
                    assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(error.getReason()).contains("\"Crate\"", "maps: Cave.");
                });
        assertThat(states()).containsExactly(state("a", "Closed"), state("b", "Open"), state("c", "Broken"));
        assertThat(maps.getMap(cave.id(), "alex").objects().getFirst().properties()).isEqualTo(properties);

        place(cave, Map.of("currentState", "a"));
        changeStates(state("a", "Closed"));
        assertThat(states()).containsExactly(state("a", "Closed"));
    }

    static Stream<Map<String, Object>> referencesToStateB() {
        return Stream.of(
                Map.of("currentState", "b"),
                Map.of("currentState", "Open"),
                Map.of("currentState", "a", "initialStateId", "b"),
                Map.of("currentState", "a", "listener", Map.of("triggerId", "t", "targetStateId", "b")));
    }

    /** The rule is only known to the editor. */
    @Test
    void objectsKeepTheirTransitionRule() {
        Map<String, Object> properties = Map.of("currentState", "a", "transitionRule", Map.of("condition", "on_interact",
                "requirement", Map.of("item", "equipment", "itemId", "sword", "consume", true)));
        place(cave, properties);
        assertThat(maps.getMap(cave.id(), "alex").objects().getFirst().properties()).isEqualTo(properties);
    }

    @Test
    void unusedStatesCanBeRemovedAndUsedOnesRenamed() {
        changeStates(state("a", "Closed"), state("b", "Open"));
        place(town, Map.of("currentState", "a", "initialStateId", "a"));
        place(cave, Map.of("currentState", "a"));

        changeStates(state("a", "Locked"));
        assertThat(states()).containsExactly(state("a", "Locked"));
    }

    @ParameterizedTest
    @MethodSource("referencesToStateB")
    void statesOfATileInUseCannotBeRemoved(Map<String, Object> properties) {
        UUID gate = types.createObjectType(projectId, "alex", new ObjectTypeRequest("Gate", "decoration", tilesetId, null, null,
                Map.of("visual", Map.of("tileIndex", 17)))).id();
        var both = tileGroups(state("a", "Closed"), state("b", "Open"));
        tilesets.updateTilesetGroups(tilesetId, "alex", both);
        save(cave, List.of(new MapObjectData(UUID.randomUUID(), gate, 1, 2, properties)));
        // Another tile has no states.
        place(town, Map.of("currentState", "b"));

        for (ThrowingCallable change : List.<ThrowingCallable>of(
                () -> tilesets.updateTilesetGroups(tilesetId, "alex", tileGroups(state("a", "Closed"))),
                () -> tilesets.updateTilesetGroups(tilesetId, "alex", List.of()),
                () -> tilesets.deleteTilesetGroup(tilesetId, "props", "alex"))) {
            assertThatThrownBy(change).isInstanceOfSatisfying(ResponseStatusException.class, error -> {
                assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
                assertThat(error.getReason()).contains("\"Gate\"", "maps: Cave.");
            });
            assertThat(tilesets.getTileset(tilesetId, "alex").groups()).hasSize(1);
        }
        tilesets.updateTilesetGroups(tilesetId, "alex", tileGroups(state("a", "Locked"), state("b", "Open")));
        save(cave, List.of());
        tilesets.updateTilesetGroups(tilesetId, "alex", tileGroups(state("a", "Closed")));
    }

    /** Tile 77 is in the slot 1,1, which has the index 17. */
    @SafeVarargs
    private List<Map<String, Object>> tileGroups(Map<String, Object>... states) {
        return List.of(Map.of("id", "props", "name", "Props", "type", "object", "tiles", List.of("0,0", "1,1"),
                "tileRefs", List.of(Map.of("tileId", 1, "x", 0, "y", 0), Map.of("tileId", 77, "x", 1, "y", 0)),
                "metadata", Map.of("tileOverrides", Map.of("77", Map.of("isStateful", true, "stateDefs", List.of(states))))));
    }

    private Map<String, Object> state(String id, String name) {
        return Map.of("id", id, "name", name);
    }

    @SafeVarargs
    private void changeStates(Map<String, Object>... states) {
        types.updateObjectType(typeId, "alex", new ObjectTypeRequest("Crate", "decoration", tilesetId, null, null,
                Map.of("isStateful", true, "stateDefs", List.of(states))));
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> states() {
        return (List<Map<String, Object>>) types.getObjectType(typeId, "alex").config().get("stateDefs");
    }

    private void place(MapResponse map, Map<String, Object> properties) {
        save(map, List.of(new MapObjectData(UUID.randomUUID(), typeId, 1, 2, properties)));
    }

    private long createTileset() {
        return tilesets.createTileset(projectId, "alex", new TilesetRequest(
                "Props", null, null, "object", null, null, null, null, null, null, null)).id();
    }

    private UUID createType(String name) {
        return types.createObjectType(projectId, "alex",
                new ObjectTypeRequest(name, "decoration", tilesetId, null, null, null)).id();
    }

    private MapResponse createMap(String name) {
        var object = new MapObjectRequest(UUID.randomUUID(), typeId, 1, 2, Map.of("currentState", "closed"));
        return maps.createMap(projectId, "alex", new MapCreateRequest(
                name, 5, 4, 16, 16, null, List.of(object), null));
    }

    /** Saves like the editor: the whole map, here without tiles. */
    private MapResponse save(MapResponse map, List<MapObjectData> objects) {
        return maps.updateMap(map.id(), "alex", new MapUpdateRequest(
                map.name(), map.width(), map.height(), map.tileWidth(), map.tileHeight(),
                map.layers().stream().map(layer -> new LayerRequest(layer.id(), layer.name(), layer.type(),
                        layer.visible(), layer.locked(), layer.order(), List.<TileCellRequest>of())).toList(),
                objects.stream().map(object -> new MapObjectRequest(
                        object.id(), object.objectTypeId(), object.x(), object.y(), object.properties())).toList(),
                null, null, null, null, maps.getMap(map.id(), "alex").version()));
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
