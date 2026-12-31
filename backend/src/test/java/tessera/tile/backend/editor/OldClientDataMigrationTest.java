package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Runs migration V48 on events, object types and layers. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class OldClientDataMigrationTest {
    private static final String GATE = "00000000-0000-0000-0000-000000000001";
    private static final String BUSH = "00000000-0000-0000-0000-000000000002";
    private static final String CURRENT_CONFIG = "{\"visual\": {\"tileIndex\": 4}, \"defaultSolid\": true}";
    private static final String GROUND = "{\"id\": 7, \"name\": \"Ground\", \"type\": \"background\", \"order\": 0, \"tiles\": [{\"x\": 1, \"y\": 1, \"tilesetId\": 1, \"tileIndex\": 2}]}";
    private static final String TOP = "{\"id\": 9, \"name\": \"Top\", \"type\": \"foreground\", \"order\": 2, \"tiles\": []}";
    private static final String OBJECTS = "{\"id\": 3, \"name\": \"Things\", \"type\": \"object\", \"order\": 1, \"tiles\": []}";
    private static final String PHASES = "[{\"phaseId\": \"a\", \"objects\": {\"added\": [], \"changed\": [{\"id\": \"b\", \"fields\": {\"properties\": null}}], \"removed\": []}}]";

    private DriverManagerDataSource dataSource;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        dataSource = MigrationDatabase.at("47");
        jdbc = new JdbcTemplate(dataSource);
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, tile_width, tile_height, columns, rows, margin, spacing, asset_type, editor_groups)
                VALUES (1, 1, 'Props', '', 16, 16, 8, 8, 0, 0, 'ENVIRONMENT',
                        '[{"id": "g", "tiles": ["4,0"], "metadata": {"tileOverrides": {"5": {"isStateful": true, "stateDefs": [{"id": "closed"}, {"id": "open"}]}}}}, {"id": "h"}]')
                """);
    }

    @Test
    void removesCopiedStatesAndTheEventColumnAndAddsObjectLayers() {
        insertType(GATE, "{\"visual\": {\"tileIndex\": 4}, \"defaultSolid\": true, \"isStateful\": true,"
                + " \"stateDefs\": [{\"id\": \"closed\"}], \"stateTransitions\": [{\"id\": \"t\"}]}");
        insertType(BUSH, "{\"visual\": {\"tileIndex\": 4}, \"defaultSolid\": true, \"isStateful\": false, \"stateDefs\": null, \"stateTransitions\": []}");
        insertMap(1, "[" + GROUND + "," + TOP + "]");
        insertEvent(null);

        migrateTo("48");

        assertThat(jdbc.queryForList("SELECT DISTINCT config = ?::jsonb FROM object_type", Boolean.class, CURRENT_CONFIG)).containsExactly(true);
        assertThat(jdbc.queryForObject("SELECT version FROM game_map", Long.class)).isEqualTo(6);
        assertThat(jdbc.queryForObject("SELECT layers = ?::jsonb FROM game_map", Boolean.class, "[" + GROUND
                + ", {\"id\": 10, \"name\": \"Objects\", \"type\": \"object\", \"visible\": true, \"locked\": false, \"order\": 1, \"tiles\": []}, " + TOP + "]")).isTrue();
        assertThat(jdbc.queryForObject("SELECT phases = ?::jsonb FROM game_map", Boolean.class, PHASES)).isTrue();
        assertThat(jdbc.queryForList("SELECT * FROM map_event")).singleElement()
                .satisfies(event -> assertThat(event).containsEntry("name", "Sign").doesNotContainKey("object_type_id"));
    }

    @Test
    void keepsCurrentData() {
        insertType(GATE, CURRENT_CONFIG);
        insertMap(1, "[" + GROUND + "," + OBJECTS + "," + TOP + "]");
        insertMap(2, "[]");
        var before = typesAndMaps();
        migrateTo("48");
        assertThat(typesAndMaps()).isEqualTo(before);
    }

    @Test
    void namesWhatWouldBeLostAndChangesNothing() {
        insertType(GATE, "{\"isStateful\": true, \"stateDefs\": [{\"id\": \"closed\"}]}");
        insertType(BUSH, "{\"isStateful\": true, \"stateDefs\": [{\"id\": \"burnt\"}]}");
        insertMap(1, "[" + GROUND + "]");
        insertEvent(GATE);
        var before = typesAndMaps();

        assertThatThrownBy(() -> migrateTo("48"))
                .hasMessageContaining("map_event 1 \"Sign\" on map 1").hasMessageContaining("object_type " + BUSH)
                .hasMessageNotContaining("object_type " + GATE);

        assertThat(typesAndMaps()).isEqualTo(before);
        assertThat(jdbc.queryForObject("SELECT object_type_id::text FROM map_event", String.class)).isEqualTo(GATE);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version = '48' AND success", Long.class)).isZero();
    }

    private void migrateTo(String version) {
        MigrationDatabase.migrate(dataSource, version);
    }

    private void insertType(String id, String config) {
        jdbc.update("INSERT INTO object_type (id, project_id, tileset_id, name, category, config) VALUES (?::uuid, 1, 1, 'Type', 'decoration', ?::jsonb)", id, config);
    }

    private void insertMap(long id, String layers) {
        jdbc.update("""
                INSERT INTO game_map (id, project_id, name, width, height, tile_width, tile_height, layers, objects, phases, version)
                VALUES (?, 1, 'Town', 5, 4, 16, 16, ?::jsonb, '[]', ?::jsonb, 5)
                """, id, layers, PHASES);
    }

    private void insertEvent(String objectTypeId) {
        jdbc.update("INSERT INTO map_event (id, map_id, name, x, y, type, properties, object_type_id) VALUES (1, 1, 'Sign', 1, 2, 'TRIGGER', '{}', ?::uuid)", objectTypeId);
    }

    private List<Map<String, Object>> typesAndMaps() {
        return jdbc.queryForList("""
                SELECT id::text, config::text, NULL AS phases, NULL AS version, updated_at FROM object_type
                UNION ALL SELECT id::text, layers::text, phases::text, version, updated_at FROM game_map ORDER BY 1, 2
                """);
    }
}
