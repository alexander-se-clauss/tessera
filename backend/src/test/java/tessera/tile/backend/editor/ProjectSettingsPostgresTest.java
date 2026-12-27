package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.editor.EditorDtos.CollisionBoxRequest;
import tessera.tile.backend.editor.EditorDtos.EntryPointRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerConfigRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectRequest;
import tessera.tile.backend.editor.model.CollisionBoxData;
import tessera.tile.backend.editor.model.EntryPointData;
import tessera.tile.backend.editor.model.Facing;

/** Two clients change different settings of one project. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class ProjectSettingsPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private TilesetService tilesets;
    @Autowired private ProjectService service;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PlatformTransactionManager transactions;

    private long projectId;
    private long mapId;
    private long spriteId;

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
        mapId = insert("""
                INSERT INTO game_map (project_id, name, width, height, tile_width, tile_height, layers)
                VALUES (?, 'Map', 5, 4, 16, 16, '[]') RETURNING id
                """, projectId);
        spriteId = createSprite();
        service.updateEntryPoint(projectId, "alex", entryPoint(1));
        service.updatePlayerConfig(projectId, "alex", player(1));
    }

    @Test
    void settingsIgnoreMissingAndStaleOverworldIds() {
        long previous = overworld("First");
        var omitted = new ProjectRequest("World", null, null, null, null);
        assertThat(service.updateProject(projectId, "alex", omitted).overworldGroupId()).isEqualTo(previous);
        assertThat(service.listProjects("alex")).singleElement().satisfies(project ->
                assertThat(project.overworldGroupId()).isEqualTo(previous));

        jdbc.update("DELETE FROM map_groups WHERE id = ?", previous);
        var stale = new ProjectRequest("World", null, null, null, previous);
        assertThat(service.updateProject(projectId, "alex", stale).overworldGroupId()).isNull();

        long current = overworld("Second");
        assertThat(service.updateProject(projectId, "alex", stale).overworldGroupId()).isEqualTo(current);
        assertThat(service.getProject(projectId, "alex").overworldGroupId()).isEqualTo(current);
    }

    private long overworld(String name) {
        return insert("""
                INSERT INTO map_groups (project_id, name, type, is_overworld)
                VALUES (?, ?, 'world', TRUE) RETURNING id
                """, projectId, name);
    }

    private long createSprite() {
        return insert("""
                INSERT INTO tileset (project_id, name, image_url, tile_width, tile_height, columns, rows, margin, spacing, asset_type)
                VALUES (?, 'Hero', '', 16, 16, 1, 1, 0, 0, 'CHARACTER') RETURNING id
                """, projectId);
    }

    @Test
    void repairsMissingSpritesAndPreservesValidPlayers() throws java.io.IOException {
        var migration = new org.springframework.core.io.ClassPathResource(
                "db/migration/V17__clear_missing_player_sprites.sql");
        String sql = migration.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        jdbc.execute(sql);
        assertStored(1, 1);

        jdbc.update("DELETE FROM tileset WHERE id = ?", spriteId);
        jdbc.execute(sql);
        var project = service.getProject(projectId, "alex");
        assertThat(project.playerConfig()).isNull();
        assertThat(project.entryPoint()).isEqualTo(new EntryPointData(mapId, 1, 0, null));
    }

    @Test
    void readsAnEntryPointWithoutADirectionAndStoresOne() {
        jdbc.update("UPDATE project SET entry_point = jsonb_build_object('mapId', ?::bigint, 'x', 1, 'y', 0) WHERE id = ?", mapId, projectId);
        assertThat(service.getProject(projectId, "alex").entryPoint()).isEqualTo(new EntryPointData(mapId, 1, 0, null));

        service.updateEntryPoint(projectId, "alex", new EntryPointRequest(mapId, 1, 0, Facing.LEFT));
        assertThat(service.getProject(projectId, "alex").entryPoint()).isEqualTo(new EntryPointData(mapId, 1, 0, Facing.LEFT));
        assertThat(jdbc.queryForObject("SELECT entry_point ->> 'facing' FROM project WHERE id = ?", String.class, projectId)).isEqualTo("left");
    }

    @Test
    void deletingSpritesOnlyClearsTheMatchingPlayerAndKeepsEntryEdits() {
        tilesets.deleteTileset(createSprite(), "alex");
        assertStored(1, 1);
        tilesets.deleteTileset(spriteId, "alex");

        var reloaded = service.getProject(projectId, "alex");
        assertThat(reloaded.entryPoint()).isEqualTo(new EntryPointData(mapId, 1, 0, null));
        assertThat(reloaded.playerConfig()).isNull();
        service.updateEntryPoint(projectId, "alex", entryPoint(2));
        var edited = service.getProject(projectId, "alex");
        assertThat(edited.entryPoint()).isEqualTo(new EntryPointData(mapId, 2, 0, null));
        assertThat(edited.playerConfig()).isNull();
    }

    @Test
    void keepsBothSettingsInBothOrders() {
        service.updateEntryPoint(projectId, "alex", entryPoint(2));
        service.updatePlayerConfig(projectId, "alex", player(2));
        assertStored(2, 2);

        service.updatePlayerConfig(projectId, "alex", player(3));
        service.updateEntryPoint(projectId, "alex", entryPoint(3));
        assertStored(3, 3);
    }

    @Test
    void keepsAnEntryPointThatWasCleared() {
        service.updateEntryPoint(projectId, "alex", null);
        service.updatePlayerConfig(projectId, "alex", player(2));

        var project = service.getProject(projectId, "alex");
        assertThat(project.entryPoint()).isNull();
        assertThat(project.playerConfig().moveSpeed()).isEqualTo(2);
    }

    @Test
    void keepsBothSettingsWhenTheRequestsOverlap() {
        var outer = new TransactionTemplate(transactions);
        var parallel = new TransactionTemplate(transactions);
        parallel.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);

        outer.executeWithoutResult(status -> {
            // Loads the project before the other request changes it.
            service.getProject(projectId, "alex");
            parallel.executeWithoutResult(other -> service.updateEntryPoint(projectId, "alex", entryPoint(2)));
            service.updatePlayerConfig(projectId, "alex", player(2));
        });

        assertStored(2, 2);
    }

    @Test
    void storesThePushDuration() {
        assertThat(service.getProject(projectId, "alex").playerConfig().pushDuration()).isNull();

        var request = new PlayerConfigRequest(spriteId, 2, 0.4, 1.5, new CollisionBoxRequest(8, 6, 1, 2), null, null, null);
        service.updatePlayerConfig(projectId, "alex", request);
        assertThat(service.getProject(projectId, "alex").playerConfig().pushDuration()).isEqualTo(0.4);
    }

    @Test
    void storesTheWalkingArea() {
        assertThat(service.getProject(projectId, "alex").playerConfig().walkingArea()).isNull();

        var request = new PlayerConfigRequest(spriteId, 2, null, null, new CollisionBoxRequest(8, 6, 1, 2), new CollisionBoxRequest(6, 3, 2, 5), null, null);
        service.updatePlayerConfig(projectId, "alex", request);
        assertThat(service.getProject(projectId, "alex").playerConfig().walkingArea()).isEqualTo(new CollisionBoxData(6, 3, 2, 5));

        // Stored before the setting existed.
        jdbc.update("UPDATE project SET player_config = (player_config::jsonb - 'walkingArea') WHERE id = ?", projectId);
        assertThat(service.getProject(projectId, "alex").playerConfig().walkingArea()).isNull();
    }

    @Test
    void storesTheSwimSkill() {
        assertThat(service.getProject(projectId, "alex").playerConfig().canSwim()).isNull();

        var request = new PlayerConfigRequest(spriteId, 2, null, null, new CollisionBoxRequest(8, 6, 1, 2), null, true, null);
        service.updatePlayerConfig(projectId, "alex", request);
        assertThat(service.getProject(projectId, "alex").playerConfig().canSwim()).isTrue();

        // Stored before the setting existed.
        jdbc.update("UPDATE project SET player_config = (player_config::jsonb - 'canSwim') WHERE id = ?", projectId);
        assertThat(service.getProject(projectId, "alex").playerConfig().canSwim()).isNull();
    }

    private void assertStored(int entryPointX, double moveSpeed) {
        var project = service.getProject(projectId, "alex");
        assertThat(project.entryPoint()).isEqualTo(new EntryPointData(mapId, entryPointX, 0, null));
        assertThat(project.playerConfig().moveSpeed()).isEqualTo(moveSpeed);
    }

    private EntryPointRequest entryPoint(int x) {
        return new EntryPointRequest(mapId, x, 0, null);
    }

    private PlayerConfigRequest player(double moveSpeed) {
        return new PlayerConfigRequest(spriteId, moveSpeed, null, null, new CollisionBoxRequest(8, 6, 1, 2), null, null, null);
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
