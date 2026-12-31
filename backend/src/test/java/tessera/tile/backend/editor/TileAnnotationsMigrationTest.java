package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Runs migration V49 with and without the column that no migration creates. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class TileAnnotationsMigrationTest {
    private DataSource dataSource;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        dataSource = MigrationDatabase.at("48");
        jdbc = new JdbcTemplate(dataSource);
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, tile_width, tile_height, columns, rows, margin, spacing)
                VALUES (1, 1, 'Ground', '/a.png', 16, 16, 4, 4, 0, 0), (2, 1, 'Props', '/b.png', 16, 16, 4, 4, 0, 0)""");
    }

    @Test
    void anUpgradedDatabaseGetsTheColumnsOfANewOne() {
        var columns = columns();
        addAnnotations();
        assertThat(columns()).hasSize(columns.size() + 1);

        migrate();

        assertThat(columns()).isEqualTo(columns);
        assertThat(jdbc.queryForList("SELECT name FROM tileset ORDER BY id", String.class)).containsExactly("Ground", "Props");
    }

    @Test
    void aNewDatabaseStaysAsItIs() {
        var columns = columns();

        migrate();

        assertThat(columns()).isEqualTo(columns);
    }

    @Test
    void annotationsStopTheMigration() {
        addAnnotations();
        jdbc.update("UPDATE tileset SET tile_annotations = '{\"3\": \"door\"}' WHERE id = 2");

        assertThatThrownBy(this::migrate).hasMessageContaining("tileset 2: its tile_annotations are not empty");

        assertThat(jdbc.queryForList("SELECT tile_annotations::text FROM tileset ORDER BY id", String.class)).containsExactly("{}", "{\"3\": \"door\"}");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version = '49' AND success", Long.class)).isZero();
    }

    private void addAnnotations() {
        jdbc.execute("ALTER TABLE tileset ADD COLUMN tile_annotations jsonb NOT NULL DEFAULT '{}'");
    }

    private void migrate() {
        MigrationDatabase.migrate(dataSource, "49");
    }

    /** All columns of all tables, without their order. */
    private List<Map<String, Object>> columns() {
        return jdbc.queryForList("""
                SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns
                WHERE table_schema = 'public' ORDER BY table_name, column_name""");
    }
}
