package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import jakarta.persistence.EntityManagerFactory;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.EditorDtos.AssignMapToGroupRequest;
import tessera.tile.backend.editor.EditorDtos.GroupNeighborCell;
import tessera.tile.backend.editor.EditorDtos.GroupNeighborsResponse;
import tessera.tile.backend.editor.EditorDtos.MapGroupRequest;
import tessera.tile.backend.editor.model.GameMapEntity;

/** Runs the map group queries on PostgreSQL with the real migrations. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets",
        "spring.jpa.properties.hibernate.generate_statistics=true"
})
class MapGroupPostgresTest {
    private static final GroupNeighborsResponse NO_NEIGHBORS = new GroupNeighborsResponse(null, null, null, null);

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private MapGroupService service;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private EntityManagerFactory entityManagerFactory;

    private long projectId;
    private long groupId;
    private long otherGroupId;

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
        groupId = group("Group");
        otherGroupId = group("Other group");
    }

    // ── Neighbors ───────────────────────────────────────────────────────────

    @Test
    void findsNeighborsOnAllFourSides() {
        long north = map("North", groupId, 5, 4, 0);
        long south = map("South", groupId, 5, 6, 0);
        long east = map("East", groupId, 6, 5, 0);
        long west = map("West", groupId, 4, 5, 0);
        map("Center", groupId, 5, 5, 0);

        assertThat(neighbors(5, 5)).isEqualTo(new GroupNeighborsResponse(
                new GroupNeighborCell(north, "North", 5, 4),
                new GroupNeighborCell(south, "South", 5, 6),
                new GroupNeighborCell(east, "East", 6, 5),
                new GroupNeighborCell(west, "West", 4, 5)));
    }

    @Test
    void ignoresMapsThatAreNotNextToTheCellInTheGroup() {
        map("Unplaced", groupId, null, null, 0);
        map("Half placed", groupId, 5, null, 0);
        map("Other group", otherGroupId, 5, 4, 0);
        map("No group", null, 5, 6, 0);
        map("Diagonal", groupId, 6, 6, 0);
        map("Two cells away", groupId, 7, 5, 0);

        assertThat(neighbors(5, 5)).isEqualTo(NO_NEIGHBORS);
    }

    @Test
    void acceptsNegativeAndExtremePositions() {
        long west = map("West", groupId, -3, -1, 0);

        assertThat(neighbors(-2, -1).west()).isEqualTo(new GroupNeighborCell(west, "West", -3, -1));
        assertThat(neighbors(Integer.MAX_VALUE, Integer.MIN_VALUE)).isEqualTo(NO_NEIGHBORS);
    }

    @Test
    void loadsNoMapsToFindNeighbors() {
        map("North", groupId, 5, 4, 0);
        map("Unrelated", null, null, null, 0);

        assertThat(mapsLoadedBy(() -> neighbors(5, 5))).isZero();
    }

    // ── Assign ──────────────────────────────────────────────────────────────

    @Test
    void placesAMapInAFreeCell() {
        long id = map("Town", null, null, null, 0);
        map("Same column", groupId, 1, 0, 0);
        map("Same row", groupId, 0, 2, 0);
        map("Other group", otherGroupId, 1, 2, 0);
        map("Unplaced", groupId, null, null, 0);

        assign(id, 1, 2);
        assertThat(position(id)).containsExactly(groupId, 1, 2);
    }

    @Test
    void rejectsAnOccupiedCellAndKeepsThePosition() {
        long id = map("Town", otherGroupId, 3, 4, 0);
        map("Cave", groupId, 1, 2, 0);

        assertThatThrownBy(() -> assign(id, 1, 2)).isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Another map already occupies position (1, 2) in this group.");
        assertThat(position(id)).containsExactly(otherGroupId, 3, 4);
    }

    @Test
    void acceptsTheCurrentCellOfTheMap() {
        long id = map("Town", groupId, 1, 2, 0);

        assign(id, 1, 2);
        assertThat(position(id)).containsExactly(groupId, 1, 2);
    }

    @Test
    void loadsOnlyTheAssignedMap() {
        long id = map("Town", null, null, null, 0);
        map("Same group", groupId, 0, 0, 0);
        map("Unrelated", null, null, null, 0);

        assertThat(mapsLoadedBy(() -> assign(id, 1, 2))).isEqualTo(1);
    }

    // ── Simultaneous requests ───────────────────────────────────────────────

    @RepeatedTest(5)
    void onlyOneOfTwoSimultaneousRequestsCreatesAnOverworld() {
        var request = new MapGroupRequest("World", "world", true, null, null);

        assertThat(statusesOf(
                () -> service.createMapGroup(projectId, "alex", request),
                () -> service.createMapGroup(projectId, "alex", request))).containsExactlyInAnyOrder(200, 409);
        assertThat(countOverworlds()).isEqualTo(1);
    }

    @RepeatedTest(5)
    void onlyOneOfTwoSimultaneousRequestsMarksItsGroupAsOverworld() {
        var request = new MapGroupRequest("World", "world", true, null, null);

        assertThat(statusesOf(
                () -> service.updateMapGroup(groupId, "alex", request),
                () -> service.updateMapGroup(otherGroupId, "alex", request))).containsExactlyInAnyOrder(200, 409);
        assertThat(countOverworlds()).isEqualTo(1);
    }

    @RepeatedTest(5)
    void onlyOneOfTwoSimultaneousRequestsPlacesItsMapInACell() {
        long town = map("Town", null, null, null, 0);
        long cave = map("Cave", null, null, null, 0);

        assertThat(statusesOf(() -> assign(town, 1, 2), () -> assign(cave, 1, 2))).containsExactlyInAnyOrder(200, 409);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM game_map WHERE grid_col = 1 AND grid_row = 2", Long.class))
                .isEqualTo(1);
    }

    // ── Delete ──────────────────────────────────────────────────────────────

    @Test
    void deletingAGroupKeepsItsMapsWithoutAPosition() {
        long placed = map("Placed", groupId, 1, 2, 0);
        long unplaced = map("Unplaced", groupId, null, null, 0);
        long other = map("Other", otherGroupId, 3, 4, 0);

        service.deleteMapGroup(groupId, "alex");

        assertThat(position(placed)).containsExactly(null, null, null);
        assertThat(position(unplaced)).containsExactly(null, null, null);
        assertThat(position(other)).containsExactly(otherGroupId, 3, 4);
        assertThat(jdbc.queryForList("SELECT id FROM map_groups", Long.class)).containsExactly(otherGroupId);
    }

    /** The maps get new timestamps one after the other, so the last one saved is the newest. */
    @Test
    void deletingAGroupReversesTheOrderOfItsMaps() {
        map("Second", groupId, 0, 0, 20);
        map("First", groupId, 1, 0, 10);
        map("Third", groupId, 2, 0, 30);

        service.deleteMapGroup(groupId, "alex");

        assertThat(jdbc.queryForList("SELECT name FROM game_map ORDER BY updated_at DESC", String.class))
                .containsExactly("Third", "Second", "First");
    }

    @Test
    void loadsOnlyTheMapsOfTheDeletedGroup() {
        map("Placed", groupId, 1, 2, 0);
        map("Unplaced", groupId, null, null, 0);
        map("Other", otherGroupId, 3, 4, 0);
        map("Unrelated", null, null, null, 0);

        assertThat(mapsLoadedBy(() -> service.deleteMapGroup(groupId, "alex"))).isEqualTo(2);
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    /** Runs both actions at the same time. */
    private List<Integer> statusesOf(Runnable first, Runnable second) {
        var barrier = new CyclicBarrier(2);
        return Stream.of(first, second)
                .map(action -> CompletableFuture.supplyAsync(() -> status(barrier, action)))
                .toList().stream()
                .map(CompletableFuture::join)
                .toList();
    }

    private static int status(CyclicBarrier barrier, Runnable action) {
        try {
            barrier.await(10, TimeUnit.SECONDS);
            action.run();
            return 200;
        } catch (ResponseStatusException exception) {
            return exception.getStatusCode().value();
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    private long countOverworlds() {
        return jdbc.queryForObject("SELECT count(*) FROM map_groups WHERE is_overworld", Long.class);
    }

    private GroupNeighborsResponse neighbors(int col, int row) {
        return service.getGroupNeighbors(groupId, "alex", col, row);
    }

    private void assign(long mapId, int col, int row) {
        service.assignMapToGroup(mapId, "alex", new AssignMapToGroupRequest(groupId, col, row));
    }

    private long mapsLoadedBy(Runnable action) {
        Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.clear();
        action.run();
        return statistics.getEntityStatistics(GameMapEntity.class.getName()).getLoadCount();
    }

    private List<Object> position(long mapId) {
        Map<String, Object> row = jdbc.queryForMap("SELECT map_group_id, grid_col, grid_row FROM game_map WHERE id = ?", mapId);
        return Arrays.asList(row.get("map_group_id"), row.get("grid_col"), row.get("grid_row"));
    }

    private long group(String name) {
        return insert("INSERT INTO map_groups (project_id, name) VALUES (?, ?) RETURNING id", projectId, name);
    }

    private long map(String name, Long group, Integer col, Integer row, int minutesAgo) {
        return insert("""
                INSERT INTO game_map (project_id, name, width, height, tile_width, tile_height, layers,
                                      map_group_id, grid_col, grid_row, updated_at)
                VALUES (?, ?, 5, 4, 16, 16, '[]', ?, ?, ?, now() - make_interval(mins => ?)) RETURNING id
                """, projectId, name, group, col, row, minutesAgo);
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
