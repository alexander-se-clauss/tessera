package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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
import tessera.tile.backend.editor.EditorDtos.LayerRequest;
import tessera.tile.backend.editor.EditorDtos.MapCreateRequest;
import tessera.tile.backend.editor.EditorDtos.MapObjectRequest;
import tessera.tile.backend.editor.EditorDtos.MapResponse;
import tessera.tile.backend.editor.EditorDtos.MapUpdateRequest;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeRequest;
import tessera.tile.backend.editor.EditorDtos.TileCellRequest;
import tessera.tile.backend.editor.EditorDtos.TilesetRequest;
import tessera.tile.backend.editor.model.MapObjectData;

/** Two maps share an object type. Skipped when Docker is not available. */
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
                null));
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
