package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import java.util.List;
import java.util.concurrent.CompletableFuture;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.EditorDtos.*;
import tessera.tile.backend.editor.MapDtos.*;

/** Runs concurrent changes of a map on PostgreSQL. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class MapConflictPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private MapService maps;
    @Autowired private MapGroupService groups;
    @Autowired private GameMapRepository repository;
    @Autowired private TransactionTemplate transaction;
    @Autowired private JdbcTemplate jdbc;

    private long projectId;
    private long groupId;
    private MapResponse map;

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
        groupId = insert("INSERT INTO map_groups (project_id, name) VALUES (?, 'Group') RETURNING id", projectId);
        map = maps.createMap(projectId, "alex", new MapCreateRequest("Town", 5, 4, 16, 16, null, null, null));
    }

    @Test
    void rejectsTheSecondUpdateOfTheSameVersion() {
        rename("First tab", map.version());

        assertConflict(() -> rename("Second tab", map.version()));
        assertThat(maps.getMap(map.id(), "alex").name()).isEqualTo("First tab");
    }

    @Test
    void acceptsAnUpdateOfTheReturnedVersion() {
        var saved = rename("City", map.version());
        assertThat(saved.version()).isEqualTo(maps.getMap(map.id(), "alex").version()).isGreaterThan(map.version());

        assertThat(rename("Village", saved.version()).name()).isEqualTo("Village");
    }

    @Test
    void rejectsAnUpdateWhileAnotherOneIsStored() {
        assertThatExceptionOfType(OptimisticLockingFailureException.class).isThrownBy(() ->
                duringAnUpdateTo("Second tab", () -> rename("First tab", map.version())));

        assertThat(maps.getMap(map.id(), "alex").name()).isEqualTo("First tab");
    }

    @Test
    void anUpdateKeepsAPositionThatWasChangedMeanwhile() {
        duringAnUpdateTo("City", () -> assign(1, 2));

        var result = maps.getMap(map.id(), "alex");
        assertThat(result.name()).isEqualTo("City");
        assertThat(List.of(result.mapGroupId(), result.gridCol(), result.gridRow())).isEqualTo(List.of(groupId, 1, 2));
    }

    /** The editor would otherwise report a conflict after the user moved the edited map in its group. */
    @Test
    void movingAMapInItsGroupKeepsTheVersion() {
        var moved = assign(1, 2);
        assertThat(moved.version()).isEqualTo(map.version());
        groups.deleteMapGroup(groupId, "alex");

        assertThat(rename("City", map.version()).name()).isEqualTo("City");
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    /** Runs the action in another transaction after the update has read the map, and before it writes. */
    private void duringAnUpdateTo(String name, Runnable action) {
        transaction.executeWithoutResult(status -> {
            repository.findById(map.id()).orElseThrow();
            CompletableFuture.runAsync(action).join();
            rename(name, map.version());
        });
    }

    private static void assertConflict(ThrowingCallable action) {
        assertThatExceptionOfType(ResponseStatusException.class).isThrownBy(action)
                .satisfies(error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
    }

    private MapResponse assign(int col, int row) {
        return groups.assignMapToGroup(map.id(), "alex", new AssignMapToGroupRequest(groupId, col, row));
    }

    private MapResponse rename(String name, long version) {
        return maps.updateMap(map.id(), "alex", new MapUpdateRequest(name, 5, 4, 16, 16, layers(), List.of(), List.of(), List.of(), List.of(), null, version));
    }

    private List<LayerRequest> layers() {
        return map.layers().stream().map(layer -> new LayerRequest(layer.id(), layer.name(), layer.type(),
                layer.visible(), layer.locked(), layer.order(), List.<TileCellRequest>of())).toList();
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
