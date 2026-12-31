package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Runs migration V50. Boxes are written as "x y width height". Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class HitboxPixelsMigrationTest {
    private DataSource dataSource;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        dataSource = MigrationDatabase.at("49");
        jdbc = new JdbcTemplate(dataSource);
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
    }

    @ParameterizedTest
    @CsvSource({
            // Twice the size, half the size, and rounded outwards.
            "32, 32, 5 3 5 6, 5 3 5 6, 10 6 10 12",
            "8, 8, 5 3 5 6, 5 3 5 6, 2 1 3 4",
            "24, 32, 5 3 5 6, 5 3 5 6, 7 6 8 12",
            // Boxes in pixels: the one of the mask, and one that does not belong to it.
            "32, 32, 5 3 5 6, 10 6 10 12, 10 6 10 12",
            "32, 32, 5 3 5 6, 3 4 5 6, 3 4 5 6",
            "16, 16, 5 3 5 6, 5 3 5 6, 5 3 5 6",
            // An empty mask.
            "32, 32, 0 0 0 0, 0 0 0 0, 0 0 0 0"})
    void theMaskShowsTheUnit(int width, int height, String mask, String before, String after) {
        String settings = "\"solid\": true, \"collisionMask\": " + mask(mask);
        tileset(1, width, height, "{\"4\": {%s, \"hitbox\": %s}, \"5\": {\"solid\": true}}".formatted(settings, box(before)));

        migrate();

        assertThat(groups(1)).isEqualTo(groupsWith("{\"4\": {%s, \"hitbox\": %s}, \"5\": {\"solid\": true}}".formatted(settings, box(after))));
    }

    @ParameterizedTest
    @CsvSource({
            // Larger than the tile, so they cannot be in pixels.
            "8, 8, 0 0 16 16, 0 0 8 8",
            "8, 8, 0 12 16 4, 0 6 8 2",
            "8, 8, 2 6 12 10, 1 3 6 5",
            "32, 8, 0 12 16 4, 0 6 32 2",
            // In pixels already.
            "32, 32, 0 0 32 32, 0 0 32 32",
            "32, 32, 0 24 32 8, 0 24 32 8",
            "32, 32, 3 4 5 6, 3 4 5 6",
            "32, 32, 0 0 0 0, 0 0 0 0",
            "16, 16, 0 12 16 4, 0 12 16 4"})
    void convertsTheFormerDefaults(int width, int height, String before, String after) {
        tileset(1, width, height, "{\"4\": {\"solid\": true, \"hitbox\": %s}}".formatted(box(before)));

        migrate();

        assertThat(groups(1)).isEqualTo(groupsWith("{\"4\": {\"solid\": true, \"hitbox\": %s}}".formatted(box(after))));
    }

    @ParameterizedTest
    @CsvSource({"32, 32, 0 0 16 16", "32, 32, 0 12 16 4", "64, 64, 2 6 12 10", "16, 32, 0 0 16 16"})
    void aBoxWithoutAClearUnitStopsTheMigrationAndChangesNothing(int width, int height, String hitbox) {
        tileset(1, 8, 8, "{\"4\": {\"hitbox\": %s}}".formatted(box("0 0 16 16")));
        tileset(2, width, height, "{\"7\": {\"hitbox\": %s}}".formatted(box(hitbox)));
        var before = everything();

        assertThatThrownBy(this::migrate).hasMessageContaining("tileset 2 \"Sheet\", group \"Water\", tile 7: the hitbox");

        assertThat(everything()).isEqualTo(before);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version = '50' AND success", Long.class)).isZero();
    }

    @Test
    void convertsSettingsWithoutATileAndIgnoresUnusualContent() {
        tileset(1, 8, 8, "{\"4\": null, \"5\": {\"hitbox\": null, \"collisionMask\": [null]}}");
        jdbc.update("UPDATE tileset SET editor_groups = jsonb_set(editor_groups, '{1,metadata,unresolvedTileOverrides}', ?::jsonb)",
                "{\"9\": {\"hitbox\": %s}}".formatted(box("0 0 16 16")));
        tileset(2, 8, 8, "{}");
        jdbc.update("UPDATE tileset SET editor_groups = '[]' WHERE id = 2");
        tileset(3, 8, 8, "null");

        migrate();

        assertThat(jdbc.queryForObject("SELECT (editor_groups #> '{1,metadata,unresolvedTileOverrides,9,hitbox}') = ?::jsonb FROM tileset WHERE id = 1",
                Boolean.class, box("0 0 8 8"))).isTrue();
    }

    private void migrate() {
        MigrationDatabase.migrate(dataSource, "50");
    }

    private void tileset(long id, int width, int height, String settings) {
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, tile_width, tile_height, columns, rows, margin, spacing, editor_groups)
                VALUES (?, 1, 'Sheet', '/sheet.png', ?, ?, 4, 4, 0, 0, ?::jsonb)""", id, width, height, groupsJson(settings));
    }

    private static String groupsJson(String settings) {
        return "[{\"id\": \"a\", \"name\": \"Plain\"}, {\"id\": \"b\", \"name\": \"Water\", \"metadata\": {\"width\": 2, \"tileOverrides\": %s}}]".formatted(settings);
    }

    private String groupsWith(String settings) {
        return jdbc.queryForObject("SELECT (?::jsonb)::text", String.class, groupsJson(settings));
    }

    private String groups(long id) {
        return jdbc.queryForObject("SELECT editor_groups::text FROM tileset WHERE id = ?", String.class, id);
    }

    private List<Map<String, Object>> everything() {
        return jdbc.queryForList("SELECT id, editor_groups::text, updated_at FROM tileset ORDER BY id");
    }

    private static String box(String box) {
        var values = box.split(" ");
        return "{\"offsetX\": %s, \"offsetY\": %s, \"width\": %s, \"height\": %s}".formatted((Object[]) values);
    }

    /** A mask in which the cells of the box are solid. */
    private static String mask(String box) {
        int[] values = Arrays.stream(box.split(" ")).mapToInt(Integer::parseInt).toArray();
        return IntStream.range(0, 16).mapToObj(y -> IntStream.range(0, 16)
                .mapToObj(x -> String.valueOf(x >= values[0] && x < values[0] + values[2] && y >= values[1] && y < values[1] + values[3]))
                .collect(Collectors.joining(", ", "[", "]"))).collect(Collectors.joining(", ", "[", "]"));
    }
}
