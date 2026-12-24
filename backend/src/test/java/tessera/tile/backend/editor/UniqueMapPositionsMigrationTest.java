package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs migration V20 on data with duplicates. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class UniqueMapPositionsMigrationTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    private JdbcTemplate jdbc;

    @Test
    void cleansUpDuplicatesAndPreventsNewOnes() {
        var dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).target("19").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One'), (2, 1, 'Two')");
        group(1, 1, true, 10);
        group(2, 1, true, 30);
        group(3, 1, false, 40);
        group(4, 2, true, 0);
        map("Old", 1, 1, 2, 20);
        map("Newest", 1, 1, 2, 10);
        map("Other cell", 1, 2, 1, 30);
        map("Other group", 2, 1, 2, 30);
        map("Unplaced", 1, null, null, 30);
        map("Unplaced too", 1, null, null, 30);

        Flyway.configure().dataSource(dataSource).load().migrate();

        assertThat(jdbc.queryForList("SELECT id FROM map_groups WHERE is_overworld ORDER BY id", Long.class))
                .containsExactly(2L, 4L);
        assertThat(jdbc.queryForList("SELECT name FROM game_map WHERE grid_col IS NOT NULL ORDER BY name", String.class))
                .containsExactly("Newest", "Other cell", "Other group");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM game_map WHERE map_group_id = 1", Long.class)).isEqualTo(5);
        assertThatExceptionOfType(DuplicateKeyException.class).isThrownBy(() -> group(5, 1, true, 0));
        assertThatExceptionOfType(DuplicateKeyException.class).isThrownBy(() -> map("Second", 1, 1, 2, 0));
    }

    private void group(long id, long projectId, boolean isOverworld, int minutesAgo) {
        jdbc.update("""
                INSERT INTO map_groups (id, project_id, name, is_overworld, created_at)
                VALUES (?, ?, 'Group', ?, now() - make_interval(mins => ?))
                """, id, projectId, isOverworld, minutesAgo);
    }

    private void map(String name, long groupId, Integer col, Integer row, int minutesAgo) {
        jdbc.update("""
                INSERT INTO game_map (project_id, name, width, height, tile_width, tile_height, layers,
                                      map_group_id, grid_col, grid_row, updated_at)
                VALUES (1, ?, 5, 4, 16, 16, '[]', ?, ?, ?, now() - make_interval(mins => ?))
                """, name, groupId, col, row, minutesAgo);
    }
}
