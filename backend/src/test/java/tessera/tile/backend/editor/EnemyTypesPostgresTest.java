package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.editor.EditorDtos.*;
import tessera.tile.backend.editor.model.*;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;

/** Stores enemy types and placed enemies on PostgreSQL. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class EnemyTypesPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");
    private static final EnemyConfigRequest CONFIG = new EnemyConfigRequest(2.5, new CollisionBoxRequest(12, 10, 2, 6),
            new EnemyMovementRequest(EnemyMovementType.WANDER, 3, PatrolAxis.VERTICAL, 5), 1, 3, List.of("fire"),
            new EnemySensesRequest(4, 6, true, EnemyReaction.FOLLOW, 2.5), List.of());

    private static final Map<String, Object> DROPS = Map.of("heart", 25, "rupee1", 6, "rupee5", 3, "rupee10", 1);

    @Autowired private EnemyTypeService types;
    @Autowired private TilesetService tilesets;
    @Autowired private MapService maps;
    @Autowired private ProjectService projects;
    @Autowired private JdbcTemplate jdbc;

    private long projectId;
    private long otherProjectId;
    private long spriteId;
    private EnemyTypeResponse slime;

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
        otherProjectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Other') RETURNING id", userId);
        spriteId = createTileset(projectId, AssetType.CHARACTER);
        slime = types.createEnemyType(projectId, "alex", new EnemyTypeRequest(" Slime ", spriteId, CONFIG));
    }

    @Test
    void createsChangesAndDeletesATypeOfAnEnemy() {
        assertThat(List.of(slime.name(), slime.projectId(), slime.spriteId())).isEqualTo(List.of("Slime", projectId, spriteId));
        assertThat(slime.config()).isEqualTo(new EnemyConfigData(2.5, new CollisionBoxData(12, 10, 2, 6),
                new EnemyMovementData(EnemyMovementType.WANDER, 3, null, null), 1, 3, List.of("fire"),
                new EnemySensesData(4, 6, true, EnemyReaction.FOLLOW, 2.5), List.of()));
        assertThat(types.getEnemyType(slime.id(), "alex").config()).isEqualTo(slime.config());

        long otherSprite = createTileset(projectId, AssetType.CHARACTER);
        types.updateEnemyType(slime.id(), "alex", new EnemyTypeRequest(
                "Bat", otherSprite, new EnemyConfigRequest(4.0, new CollisionBoxRequest(8, 8, 0, 0),
                new EnemyMovementRequest(EnemyMovementType.PATROL, null, PatrolAxis.VERTICAL, 5), 0, 1, List.of(), null, List.of())));
        assertThat(types.listEnemyTypes(projectId, "alex")).singleElement().satisfies(bat -> {
            assertThat(bat.id()).isEqualTo(slime.id());
            assertThat(List.of(bat.name(), bat.spriteId())).isEqualTo(List.of("Bat", otherSprite));
            assertThat(bat.config()).isEqualTo(new EnemyConfigData(4.0, new CollisionBoxData(8, 8, 0, 0),
                    new EnemyMovementData(EnemyMovementType.PATROL, null, PatrolAxis.VERTICAL, 5), 0, 1, List.of(), null, List.of()));
        });
        assertThat(types.listEnemyTypes(otherProjectId, "alex")).isEmpty();

        types.deleteEnemyType(slime.id(), "alex");
        assertThat(types.listEnemyTypes(projectId, "alex")).isEmpty();
    }

    @Test
    void readsConfigurationsWithoutLaterSettings() {
        jdbc.update("UPDATE enemy_type SET config = '{}'");
        assertThat(types.getEnemyType(slime.id(), "alex").config()).isEqualTo(new EnemyConfigData(null, null, null, null, null, null, null, null));
    }

    @Test
    void storesAttacksAndKeepsTheirLinksAfterAChangeOfTheSprite() {
        jdbc.update("UPDATE tileset SET metadata = ?::jsonb WHERE id = ?", """
                {"actions": [{"id": "bite", "name": "Bite", "sequences": {"right": {"steps": [{"id": "r1", "duration": 100}]}}}]}""", spriteId);
        var attack = new EnemyAttackData("a", "Bite", 1.5, 800, List.of(EnemyAttackData.Entry.pause(200),
                EnemyAttackData.Entry.action("bite", 2, Map.of("r1", new EquipmentData.Area(16, 0, 8, 8)))));
        var saved = types.updateEnemyType(slime.id(), "alex", withAttacks(spriteId, attack));
        assertThat(saved.config().attacks()).containsExactly(attack);
        assertThat(types.getEnemyType(slime.id(), "alex").config().attacks()).containsExactly(attack);
        assertThat(jdbc.queryForObject("SELECT config -> 'attacks' -> 0 -> 'sequence' ->> 0 FROM enemy_type", String.class))
                .isEqualTo("{\"type\": \"pause\", \"duration\": 200}");

        long otherSprite = createTileset(projectId, AssetType.CHARACTER);
        assertThatIllegalArgumentException().isThrownBy(() -> types.createEnemyType(projectId, "alex", withAttacks(otherSprite, attack)))
                .withMessageContaining("does not have");
        assertThat(types.updateEnemyType(slime.id(), "alex", withAttacks(otherSprite, attack)).config().attacks()).containsExactly(attack);
    }

    @Test
    void storesAndChecksDrops() {
        assertThat(types.updateEnemyType(slime.id(), "alex", withDrops(DROPS)).config().drops()).isEqualTo(DROPS);
        assertThat(types.getEnemyType(slime.id(), "alex").config().drops()).isEqualTo(DROPS);
        assertThatIllegalArgumentException().isThrownBy(() -> types.updateEnemyType(slime.id(), "alex",
                withDrops(Map.of("heart", 100, "rupee1", 1, "rupee5", 0, "rupee10", 0)))).withMessageContaining("more than 100%");
        assertThat(types.getEnemyType(slime.id(), "alex").config().drops()).isEqualTo(DROPS);
    }

    private EnemyTypeRequest withDrops(Map<String, Object> drops) {
        return new EnemyTypeRequest("Slime", spriteId, new EnemyConfigRequest(CONFIG.moveSpeed(), CONFIG.collisionBox(), CONFIG.movement(),
                CONFIG.touchDamage(), CONFIG.hitPoints(), CONFIG.immuneTags(), CONFIG.senses(), List.of(), null, drops));
    }

    @Test
    void refusesOtherUsers() {
        var request = new EnemyTypeRequest("Bat", spriteId, CONFIG);
        for (ThrowingCallable access : List.<ThrowingCallable>of(
                () -> types.listEnemyTypes(projectId, "eve"),
                () -> types.createEnemyType(projectId, "eve", request),
                () -> types.getEnemyType(slime.id(), "eve"),
                () -> types.updateEnemyType(slime.id(), "eve", request),
                () -> types.deleteEnemyType(slime.id(), "eve"))) {
            assertThatThrownBy(access).isInstanceOf(AccessDeniedException.class);
        }
        assertThat(types.getEnemyType(slime.id(), "alex").name()).isEqualTo("Slime");
    }

    @Test
    void acceptsOnlyCharacterSpritesOfTheProject() {
        for (long invalid : new long[] {
                createTileset(otherProjectId, AssetType.CHARACTER), createTileset(projectId, AssetType.ENVIRONMENT), 999_999}) {
            assertThatIllegalArgumentException().isThrownBy(() ->
                    types.createEnemyType(projectId, "alex", new EnemyTypeRequest("Bat", invalid, CONFIG)));
            assertThatIllegalArgumentException().isThrownBy(() ->
                    types.updateEnemyType(slime.id(), "alex", new EnemyTypeRequest("Bat", invalid, CONFIG)));
        }
        assertThat(types.listEnemyTypes(projectId, "alex")).extracting(EnemyTypeResponse::name).containsExactly("Slime");
    }

    @Test
    void migratesExistingPlacementsBeforeRemovingTypeReturns() {
        var town = createMap("Town");
        var bat = types.createEnemyType(projectId, "alex", new EnemyTypeRequest("Bat", spriteId, CONFIG));
        jdbc.update("UPDATE enemy_type SET config = config || '{\"returns\":\"never\"}'::jsonb WHERE id = ?", slime.id());
        jdbc.update("""
                UPDATE game_map SET enemies = jsonb_build_array(
                    jsonb_build_object('enemyTypeId', ?, 'triggerId', 'door'),
                    jsonb_build_object('enemyTypeId', ?),
                    jsonb_build_object('enemyTypeId', ?))
                WHERE id = ?
                """, slime.id(), bat.id(), slime.id(), town.id());

        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V33__move_enemy_returns_to_placements.sql"))
                .execute(jdbc.getDataSource());

        assertThat(jdbc.queryForList("SELECT e ->> 'returns' FROM game_map, jsonb_array_elements(enemies) e", String.class))
                .containsExactly("never", "on_room_exit", "never");
        assertThat(jdbc.queryForObject("SELECT enemies -> 0 ->> 'triggerId' FROM game_map", String.class)).isEqualTo("door");
        assertThat(jdbc.queryForObject("SELECT config ->> 'returns' FROM enemy_type WHERE id = ?", String.class, slime.id())).isNull();
    }

    @Test
    void storesEnemiesWithTheirMap() {
        var town = createMap("Town");
        assertThat(town.enemies()).isEmpty();
        var enemies = List.of(new PlacedEnemyData(UUID.randomUUID(), slime.id(), 1, 2, Facing.LEFT, "door", EnemyReturn.NEVER, "bundled:boss", true, DROPS), enemy(4, 3, Facing.UP));

        var saved = save(town, enemies);
        assertThat(saved.version()).isGreaterThan(town.version());
        assertThat(maps.getMap(town.id(), "alex").enemies()).isEqualTo(enemies);
        assertThat(jdbc.queryForObject("SELECT enemies -> 0 ->> 'facing' FROM game_map", String.class)).isEqualTo("left");

        // Another tab still has the map without enemies.
        assertConflict(() -> save(town, List.of()), "changed elsewhere");
        assertThat(maps.getMap(town.id(), "alex").enemies()).isEqualTo(enemies);

        assertThat(save(saved, null).enemies()).isEqualTo(enemies);

        // As stored before enemies could send a trigger.
        jdbc.update("UPDATE game_map SET enemies = jsonb_build_array((enemies -> 0) - 'triggerId' - 'music' - 'isBoss' - 'drops')");
        assertThat(maps.getMap(town.id(), "alex").enemies()).singleElement()
                .isEqualTo(new PlacedEnemyData(enemies.getFirst().id(), slime.id(), 1, 2, Facing.LEFT, null, EnemyReturn.NEVER));
    }

    @Test
    void placedTypesCannotBeDeleted() {
        var town = save(createMap("Town"), List.of(enemy(1, 2, Facing.DOWN)));
        var cave = save(createMap("Cave"), List.of(enemy(0, 0, Facing.DOWN)));
        createMap("Empty");

        assertConflict(() -> types.deleteEnemyType(slime.id(), "alex"), "Enemy type \"Slime\" is still used on these maps: Cave, Town.");
        save(town, List.of());
        assertConflict(() -> types.deleteEnemyType(slime.id(), "alex"), "maps: Cave.");
        save(cave, List.of());
        types.deleteEnemyType(slime.id(), "alex");
        assertThat(types.listEnemyTypes(projectId, "alex")).isEmpty();
    }

    @Test
    void spritesOfEnemyTypesCannotBeDeleted() {
        types.createEnemyType(projectId, "alex", new EnemyTypeRequest("Bat", spriteId, CONFIG));
        assertConflict(() -> tilesets.deleteTileset(spriteId, "alex"), "still used by these enemy types: Bat, Slime.");

        types.listEnemyTypes(projectId, "alex").forEach(type -> types.deleteEnemyType(type.id(), "alex"));
        tilesets.deleteTileset(spriteId, "alex");
        assertThat(tilesets.listTilesets(projectId, "alex")).isEmpty();
    }

    @Test
    void aProjectWithEnemiesCanBeDeleted() {
        save(createMap("Town"), List.of(enemy(1, 2, Facing.DOWN)));
        projects.deleteProject(projectId, "alex");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM enemy_type", Long.class)).isZero();
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    private static void assertConflict(ThrowingCallable action, String reason) {
        assertThatThrownBy(action).isInstanceOfSatisfying(ResponseStatusException.class, error -> {
            assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(error.getReason()).contains(reason);
        });
    }

    private static EnemyTypeRequest withAttacks(long sprite, EnemyAttackData... attacks) {
        return new EnemyTypeRequest("Slime", sprite, new EnemyConfigRequest(CONFIG.moveSpeed(), CONFIG.collisionBox(), CONFIG.movement(),
                CONFIG.touchDamage(), CONFIG.hitPoints(), CONFIG.immuneTags(), CONFIG.senses(), List.of(attacks)));
    }

    private PlacedEnemyData enemy(int x, int y, Facing facing) {
        return new PlacedEnemyData(UUID.randomUUID(), slime.id(), x, y, facing, null, EnemyReturn.ON_RESPAWN);
    }

    private long createTileset(long project, AssetType type) {
        return tilesets.createTileset(project, "alex", new TilesetRequest(
                "Sprite", "data:image/png;base64,AA==", type, null, null, null, null, null, null, null, null)).id();
    }

    private MapResponse createMap(String name) {
        return maps.createMap(projectId, "alex", new MapCreateRequest(name, 5, 4, 16, 16, null, null, null));
    }

    private MapResponse save(MapResponse map, List<PlacedEnemyData> enemies) {
        return maps.updateMap(map.id(), "alex", new MapUpdateRequest(
                map.name(), map.width(), map.height(), map.tileWidth(), map.tileHeight(),
                map.layers().stream().map(layer -> new LayerRequest(layer.id(), layer.name(), layer.type(),
                        layer.visible(), layer.locked(), layer.order(), List.<TileCellRequest>of())).toList(),
                null,
                enemies == null ? null : enemies.stream().map(enemy -> new PlacedEnemyRequest(
                        enemy.id(), enemy.enemyTypeId(), enemy.x(), enemy.y(), enemy.facing(), enemy.triggerId(), enemy.returns(), enemy.music(), enemy.isBoss(), enemy.drops())).toList(),
                null, null, null, map.version()));
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
