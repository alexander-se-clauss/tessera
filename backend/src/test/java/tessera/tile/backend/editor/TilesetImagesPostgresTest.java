package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.editor.tileset.TilesetDtos.MoveTileRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileRegionRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;
import tessera.tile.backend.editor.EditorDtos.TilesetResponse;

/** Which image files remain after committed and rolled back changes. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password="
})
class TilesetImagesPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");
    @TempDir private static Path root;

    @Autowired private TilesetService service;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PlatformTransactionManager transactions;

    private final TileRegionRequest region = new TileRegionRequest("tile", 0, 0, 16, 16, null, null, false, null, null, null);
    private MockMultipartFile png;
    private long projectId;
    private long id;

    @DynamicPropertySource
    static void environment(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("asset.storage.base-path", () -> root.toString());
    }

    @BeforeEach
    void setUp() throws IOException {
        jdbc.update("TRUNCATE user_account CASCADE");
        long userId = insert("INSERT INTO user_account (username, password_hash, role) VALUES ('alex', '-', 'USER') RETURNING id");
        projectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Project') RETURNING id", userId);
        id = create(null).id();
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(16, 16, BufferedImage.TYPE_INT_ARGB), "png", bytes);
        png = new MockMultipartFile("source", bytes.toByteArray());
    }

    @Test
    void editsKeepOnlyTheCurrentImage() throws IOException {
        service.assignTileToTilesetGroup(id, "ground", "alex", png, region);
        assertOnlyCurrentImages(id);
        service.addTiles(id, "alex", png, List.of(region));
        service.restitchTile(id, 0, 0, "alex", png, region);
        service.updateTilesetGroups(id, "alex", List.of(Map.of("id", "ground", "name", "Ground", "tiles", List.of("0,0", "1,0"))));
        service.removeTileFromTilesetGroup(id, "ground", 1, 0, "alex");
        assertOnlyCurrentImages(id);

        long target = create(null).id();
        service.moveTileToTilesetGroup(id, "ground", 0, 0, "alex", new MoveTileRequest(target, "ground", false));
        assertOnlyCurrentImages(id, target);

        service.updateTileset(target, "alex", request("data:image/png;base64,AA=="));
        assertOnlyCurrentImages(id);
        service.deleteTileset(id, "alex");
        assertThat(files()).isEmpty();
    }

    @Test
    void imagesOfOtherTilesetsStayUntilTheirLastUse() throws IOException {
        String shared = service.getTileset(id, "alex").imageUrl();
        long copy = create(shared).id();

        service.addTiles(id, "alex", png, List.of(region));
        assertOnlyCurrentImages(id, copy);
        service.deleteTileset(copy, "alex");
        assertOnlyCurrentImages(id);
    }

    @Test
    void imagesOfOtherProjectsAreNeverDeleted() throws IOException {
        Path source = Files.createDirectories(root.resolve("projects/999/tilesets")).resolve("source.png");
        Files.write(source, png.getBytes());
        jdbc.update("UPDATE tileset SET image_url = '/assets/projects/999/tilesets/source.png' WHERE id = ?", id);

        service.addTiles(id, "alex", png, List.of(region));
        service.deleteTileset(id, "alex");
        assertThat(source).isRegularFile();
    }

    @Test
    void rollbacksKeepTheLiveImages() {
        service.assignTileToTilesetGroup(id, "ground", "alex", png, region);
        long target = create(null).id();
        List<Runnable> changes = List.of(
                () -> service.addTiles(id, "alex", png, List.of(region)),
                () -> service.moveTileToTilesetGroup(id, "ground", 0, 0, "alex", new MoveTileRequest(target, "ground", false)),
                () -> service.updateTileset(id, "alex", request("data:image/png;base64,AA==")),
                () -> service.deleteTileset(id, "alex"));
        for (Runnable change : changes) {
            new TransactionTemplate(transactions).executeWithoutResult(status -> {
                change.run();
                status.setRollbackOnly();
            });
            assertThat(file(id)).isRegularFile();
            assertThat(file(target)).isRegularFile();
        }
    }

    private void assertOnlyCurrentImages(Long... tilesetIds) throws IOException {
        assertThat(files()).containsExactlyInAnyOrderElementsOf(java.util.stream.Stream.of(tilesetIds).map(this::file).toList());
    }

    private Path file(long tilesetId) {
        return root.resolve(service.getTileset(tilesetId, "alex").imageUrl().substring("/assets/".length()));
    }

    private List<Path> files() throws IOException {
        try (var files = Files.list(root.resolve("projects/" + projectId + "/tilesets"))) {
            return files.toList();
        }
    }

    private TilesetResponse create(String imageUrl) {
        long created = service.createTileset(projectId, "alex", request(imageUrl)).id();
        return service.updateTilesetGroups(created, "alex",
                List.of(Map.of("id", "ground", "name", "Ground", "tiles", List.of())));
    }

    private TilesetRequest request(String imageUrl) {
        return new TilesetRequest("Sheet", imageUrl, null, null, null, null, null, null, null, null, null);
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
