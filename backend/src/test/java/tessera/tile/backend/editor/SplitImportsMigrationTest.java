package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs migration V40 with and without data of the import that split a PNG into tiles. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class SplitImportsMigrationTest {
    private static final String IMPORT = """
            INSERT INTO asset_import (id, project_id, name, asset_type, status, tile_width, tile_height, source_image_path)
            VALUES (5, 1, 'Forest', 'ENVIRONMENT', 'SAVED', 16, 16, '/assets/imports/a/source.png');""";
    private static final String TILE = """
            INSERT INTO extracted_tile (id, import_id, tile_index, hash, image_path, source_occurrences)
            VALUES (6, 5, 0, 'abc', '/assets/imports/a/tiles/0.png', '[]');""";

    /** Every test gets its own empty database. */
    @Container
    private final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");

    private DriverManagerDataSource dataSource;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        migrate("39");
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        tileset(1, "ENVIRONMENT", "/assets/projects/1/tilesets/a.png");
        tileset(2, "CHARACTER", "data:image/png;base64,AA==");
    }

    @Test
    void dropsTheEmptyTablesAndKeepsTheTilesets() {
        String columns = "SELECT id, image_url, metadata::text, tile_map::text, editor_groups::text, asset_type, updated_at FROM tileset ORDER BY id";
        var before = jdbc.queryForList(columns);

        migrate("40");

        assertThat(jdbc.queryForList(columns)).isEqualTo(before);
        assertThat(jdbc.queryForList("""
                SELECT table_name FROM information_schema.tables
                WHERE table_name IN ('asset_import', 'extracted_tile', 'tile_group', 'tileset_tile')""")).isEmpty();
        assertThat(jdbc.queryForList("SELECT 1 FROM information_schema.columns WHERE column_name = 'source_import_id'")).isEmpty();
    }

    @Test
    void writesAssetTypesInUpperCase() {
        tileset(3, "environment", "/assets/projects/1/tilesets/b.png");
        tileset(4, "Character", "data:image/png;base64,AA==");

        migrate("40");
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, tile_width, tile_height, columns, rows, margin, spacing)
                VALUES (5, 1, 'Default', '', 16, 16, 16, 1, 0, 0)""");

        assertThat(jdbc.queryForList("SELECT asset_type FROM tileset ORDER BY id", String.class))
                .containsExactly("ENVIRONMENT", "CHARACTER", "ENVIRONMENT", "CHARACTER", "ENVIRONMENT");
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "import   | asset_import 5 still exists",
            "tile     | extracted_tile 6 still exists",
            "group    | tile_group 7 still exists",
            "sheet    | tileset_tile 8 still exists",
            "tileset  | tileset 1 still belongs to an asset import",
            "image    | tileset 1 still uses an image of an asset import",
            "type     | tileset 1 has the unknown asset type \"sound\""})
    void changesNothingIfDataWouldBeLost(String data, String message) {
        jdbc.execute(switch (data) {
            case "import" -> IMPORT;
            case "tile" -> IMPORT + TILE;
            case "group" -> IMPORT + """
                    INSERT INTO tile_group (id, import_id, name, type, category, tile_refs, order_index)
                    VALUES (7, 5, 'Ground', 'ENVIRONMENT', 'GROUP', '[]', 0)""";
            case "sheet" -> IMPORT + TILE + """
                    INSERT INTO tileset_tile (id, tileset_id, extracted_tile_id, tile_index, image_path)
                    VALUES (8, 1, 6, 0, '/assets/imports/a/tiles/0.png')""";
            case "tileset" -> IMPORT + "UPDATE tileset SET source_import_id = 5 WHERE id = 1";
            case "image" -> "UPDATE tileset SET image_url = '/assets/imports/a/source.png' WHERE id = 1";
            default -> "UPDATE tileset SET asset_type = 'sound' WHERE id = 1";
        });
        tileset(3, "environment", "/assets/projects/1/tilesets/b.png");
        String everything = """
                SELECT (SELECT jsonb_agg(t ORDER BY id) FROM tileset t)::text AS tilesets, (SELECT jsonb_agg(t) FROM asset_import t)::text AS imports,
                    (SELECT jsonb_agg(t) FROM extracted_tile t)::text AS tiles, (SELECT jsonb_agg(t) FROM tile_group t)::text AS groups,
                    (SELECT jsonb_agg(t) FROM tileset_tile t)::text AS sheet_tiles""";
        var before = jdbc.queryForMap(everything);

        assertThatThrownBy(() -> migrate("40")).hasMessageContaining(message);

        assertThat(jdbc.queryForMap(everything)).isEqualTo(before);
        assertThat(jdbc.queryForObject("SELECT max(version::numeric) FROM flyway_schema_history", Integer.class)).isEqualTo(39);
    }

    private void migrate(String version) {
        Flyway.configure().dataSource(dataSource).target(version).load().migrate();
    }

    private void tileset(long id, String assetType, String imageUrl) {
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, tile_width, tile_height, columns, rows, margin, spacing,
                    asset_type, metadata, tile_map, editor_groups)
                VALUES (?, 1, 'Sheet', ?, 16, 16, 16, 1, 0, 0, ?, '{"a": 1}', '{"0,0": {}}', '[{"id": "g", "tiles": ["0,0"]}]')
                """, id, imageUrl, assetType);
    }
}
