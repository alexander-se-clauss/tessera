package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.stream.IntStream;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.common.NotFoundException;
import tessera.tile.backend.editor.tileset.TilesetDtos.MoveTileRequest;
import tessera.tile.backend.editor.EditorDtos.SourceImageResponse;
import tessera.tile.backend.editor.tileset.TilesetDtos.SourceRegion;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileFrameRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileRegionRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;
import tessera.tile.backend.editor.EditorDtos.TilesetResponse;

/** Stored source images and the tiles that are cut from them. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password="
})
class SourceImagesPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");
    @TempDir private static Path root;

    @Autowired private SourceImageService images;
    @Autowired private TilesetService tilesets;
    @Autowired private ProjectService projects;
    @Autowired private AssetAccessService access;
    @Autowired private JdbcTemplate jdbc;

    private long projectId;
    private long otherProjectId;

    @DynamicPropertySource
    static void environment(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("asset.storage.base-path", () -> root.toString());
    }

    @BeforeEach
    void setUp() {
        jdbc.update("TRUNCATE user_account CASCADE");
        long userId = insert("INSERT INTO user_account (username, password_hash, role) VALUES ('alex', '-', 'USER') RETURNING id");
        jdbc.update("INSERT INTO user_account (username, password_hash, role) VALUES ('eve', '-', 'USER')");
        projectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Project') RETURNING id", userId);
        otherProjectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Other') RETURNING id", userId);
    }

    @Test
    void storesTheSameFileOncePerProject() throws IOException {
        SourceImageResponse first = store(projectId, "forest.png", 1);
        assertThat(store(projectId, "copy of forest.png", 1)).isEqualTo(first);
        SourceImageResponse second = store(projectId, "forest.png", 2);
        SourceImageResponse elsewhere = store(otherProjectId, "forest.png", 1);

        assertThat(images.listSourceImages(projectId, "alex")).containsExactly(second, first);
        assertThat(images.listSourceImages(otherProjectId, "alex")).containsExactly(elsewhere);
        assertThat(first).extracting(SourceImageResponse::fileName, SourceImageResponse::width, SourceImageResponse::height)
                .containsExactly("forest.png", 64, 32);
        try (var files = Files.list(root.resolve("projects/" + projectId + "/sources"))) {
            assertThat(files).hasSize(2);
        }
    }

    @Test
    void storesTheSameFileOnceWhenItIsUploadedAtTheSameTime() {
        var uploads = IntStream.range(0, 4)
                .mapToObj(index -> CompletableFuture.supplyAsync(() -> store(projectId, "forest.png", 1)))
                .toList();
        assertThat(uploads.stream().map(CompletableFuture::join).distinct()).hasSize(1);
        assertThat(images.listSourceImages(projectId, "alex")).hasSize(1);
    }

    @Test
    void restoresAMissingFile() throws IOException {
        SourceImageResponse image = store(projectId, "forest.png", 1);
        Files.delete(file(image.imageUrl()));
        store(projectId, "forest.png", 1);
        assertThat(file(image.imageUrl())).isRegularFile();
    }

    @Test
    void imagesAreOnlyForTheOwnerOfTheProject() {
        SourceImageResponse image = store(projectId, "forest.png", 1);
        assertThat(access.canRead(image.imageUrl(), "alex")).isTrue();
        assertThat(access.canRead(image.imageUrl(), "eve")).isFalse();
        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> images.listSourceImages(projectId, "eve"));
        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> images.storeSourceImage(projectId, "eve", png("a.png", 1)));

        long tileset = createTileset(otherProjectId);
        assertThatExceptionOfType(NotFoundException.class).isThrownBy(() -> assign(tileset, image, 0, 0));
    }

    @Test
    void rejectsFilesThatAreNoPng() {
        var text = new MockMultipartFile("file", "notes.png", "image/png", "text".getBytes());
        assertThatIllegalArgumentException().isThrownBy(() -> images.storeSourceImage(projectId, "alex", text));
        assertThat(images.listSourceImages(projectId, "alex")).isEmpty();
    }

    @Test
    void oneTilesetUsesSeveralImagesAndOneImageSeveralTilesets() throws IOException {
        SourceImageResponse forest = store(projectId, "forest.png", 1);
        SourceImageResponse cave = store(projectId, "cave.png", 2);
        long first = createTileset(projectId);
        long second = createTileset(projectId);
        assign(first, forest, 16, 0);
        TilesetResponse sheet = assign(first, cave, 3, 5);
        TilesetResponse other = assign(second, forest, 16, 0);

        assertThat(source(sheet, "0,0")).isEqualTo(region(forest, 16, 0));
        assertThat(source(sheet, "1,0")).isEqualTo(region(cave, 3, 5));
        assertThat(source(other, "0,0")).isEqualTo(region(forest, 16, 0));
        assertThat(pixel(sheet, 0, 0)).isEqualTo(color(1, 16, 0));
        assertThat(pixel(sheet, 16, 0)).isEqualTo(color(2, 3, 5));
    }

    @Test
    void cutsATileAgainIntoTheSameSlot() throws IOException {
        SourceImageResponse forest = store(projectId, "forest.png", 1);
        long tileset = createTileset(projectId);
        assign(tileset, forest, 0, 0);
        assign(tileset, forest, 32, 0);

        TilesetResponse sheet = tilesets.restitchTile(tileset, 0, 0, "alex", null,
                tile(forest, 5, 7, List.of("#ff0000"), List.of("1,2")));

        assertThat(sheet.tileMap()).containsOnlyKeys("0,0", "1,0");
        assertThat(source(sheet, "0,0")).isEqualTo(region(forest, 5, 7));
        assertThat(slot(sheet, "0,0")).containsEntry("blockedColors", List.of("#ff0000")).containsEntry("deletedPixels", List.of("1,2"));
        assertThat(pixel(sheet, 0, 0)).isEqualTo(color(1, 5, 7));
        assertThat(pixel(sheet, 16, 0)).isEqualTo(color(1, 32, 0));
    }

    @Test
    void framesCanHaveDifferentImagesOrNone() throws IOException {
        SourceImageResponse forest = store(projectId, "forest.png", 1);
        SourceImageResponse cave = store(projectId, "cave.png", 2);
        long tileset = createTileset(projectId);
        assign(tileset, forest, 0, 0);
        var animation = new TileRegionRequest("tile", 0, 0, 16, 16, null, null, true, 100, List.of(
                frame(forest, 1, 1), new TileFrameRequest(16, 0, 16, 16, null, null, null), frame(cave, 48, 16)), null);

        TilesetResponse sheet = tilesets.restitchTile(tileset, 0, 0, "alex", png("strip.png", 3), animation);

        assertThat(source(sheet, "0,0")).isEqualTo(region(forest, 1, 1));
        assertThat(source(sheet, "1,0")).isNull();
        assertThat(source(sheet, "2,0")).isEqualTo(region(cave, 48, 16));
        assertThat(List.of(pixel(sheet, 0, 0), pixel(sheet, 16, 0), pixel(sheet, 32, 0)))
                .containsExactly(color(1, 1, 1), color(3, 16, 0), color(2, 48, 16));
    }

    @Test
    void tilesKeepTheirSourceWhenTheyAreMovedOrTheirGroupsAreSaved() {
        SourceImageResponse forest = store(projectId, "forest.png", 1);
        long tileset = createTileset(projectId);
        long target = createTileset(projectId);
        assign(tileset, forest, 0, 0);
        tilesets.restitchTile(tileset, 0, 0, "alex", null, new TileRegionRequest(
                "tile", 0, 0, 16, 16, null, null, true, 100, List.of(frame(forest, 1, 2), frame(forest, 3, 4)), null));

        TilesetResponse saved = tilesets.updateTilesetGroups(tileset, "alex", List.of(Map.of(
                "id", "ground", "name", "Ground", "tiles", List.of("0,0"), "tileRefs", List.of(Map.of("tileId", 1, "x", 0, "y", 0)),
                "metadata", Map.of("tileOverrides", Map.of("1", Map.of("deletedPixels", List.of("1,1")))))));
        assertThat(source(saved, "0,0")).isEqualTo(region(forest, 1, 2));

        for (boolean duplicate : new boolean[] {true, false}) {
            TilesetResponse moved = tilesets.moveTileToTilesetGroup(
                    tileset, "ground", 0, 0, "alex", new MoveTileRequest(target, "ground", duplicate));
            String[] slots = duplicate ? new String[] {"0,0", "1,0"} : new String[] {"2,0", "3,0"};
            assertThat(source(moved, slots[0])).isEqualTo(region(forest, 1, 2));
            assertThat(source(moved, slots[1])).isEqualTo(region(forest, 3, 4));
        }
    }

    @Test
    void regionsCannotLeaveTheImage() {
        SourceImageResponse forest = store(projectId, "forest.png", 1);
        long tileset = createTileset(projectId);
        for (int[] position : new int[][] {{-1, 0}, {49, 0}, {0, 17}}) {
            assertThatIllegalArgumentException().isThrownBy(() -> assign(tileset, forest, position[0], position[1]));
        }
        assertThat(tilesets.getTileset(tileset, "alex").tileMap()).isEmpty();
        assertThatIllegalArgumentException().isThrownBy(() -> tilesets.assignTileToTilesetGroup(tileset, "ground", "alex", null,
                new TileRegionRequest("tile", 0, 0, 16, 16, null, null, false, null, null, null)));
    }

    @Test
    void imagesStayWithoutTilesAndGoWithTheirProject() {
        SourceImageResponse forest = store(projectId, "forest.png", 1);
        long tileset = createTileset(projectId);
        assign(tileset, forest, 0, 0);
        tilesets.deleteTileset(tileset, "alex");
        assertThat(images.listSourceImages(projectId, "alex")).containsExactly(forest);
        assertThat(file(forest.imageUrl())).isRegularFile();

        projects.deleteProject(projectId, "alex");
        assertThat(file(forest.imageUrl())).doesNotExist();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM source_image", Integer.class)).isZero();
    }

    private TilesetResponse assign(long tilesetId, SourceImageResponse image, int x, int y) {
        return tilesets.assignTileToTilesetGroup(tilesetId, "ground", "alex", null, tile(image, x, y, null, null));
    }

    private TileRegionRequest tile(SourceImageResponse image, int x, int y, List<String> colors, List<String> pixels) {
        return new TileRegionRequest("tile", 0, 0, 16, 16, colors, pixels, false, null, null, new SourceRegion(image.id(), x, y));
    }

    private TileFrameRequest frame(SourceImageResponse image, int x, int y) {
        return new TileFrameRequest(0, 0, 16, 16, null, null, new SourceRegion(image.id(), x, y));
    }

    private long createTileset(long project) {
        long id = tilesets.createTileset(project, "alex",
                new TilesetRequest("Sheet", null, null, null, null, null, null, null, null, null, null)).id();
        tilesets.updateTilesetGroups(id, "alex", List.of(Map.of("id", "ground", "name", "Ground", "tiles", List.of())));
        return id;
    }

    private static Map<String, Object> region(SourceImageResponse image, int x, int y) {
        return Map.of("imageId", image.id().intValue(), "x", x, "y", y, "width", 16, "height", 16);
    }

    /** Read from the database, where numbers have the type of the JSON. */
    private Object source(TilesetResponse sheet, String slot) {
        return slot(tilesets.getTileset(sheet.id(), "alex"), slot).get("source");
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> slot(TilesetResponse sheet, String slot) {
        return (Map<String, Object>) sheet.tileMap().get(slot);
    }

    private int pixel(TilesetResponse sheet, int x, int y) throws IOException {
        return ImageIO.read(file(sheet.imageUrl()).toFile()).getRGB(x, y);
    }

    private Path file(String imageUrl) {
        return root.resolve(imageUrl.substring("/assets/".length()));
    }

    private SourceImageResponse store(long project, String name, int seed) {
        return images.storeSourceImage(project, "alex", png(name, seed));
    }

    /** Each pixel has its own color, which also depends on the image. */
    private static int color(int seed, int x, int y) {
        return 0xff000000 | seed << 16 | x << 8 | y;
    }

    private static MockMultipartFile png(String name, int seed) {
        var image = new BufferedImage(64, 32, BufferedImage.TYPE_INT_ARGB);
        for (int y = 0; y < 32; y += 1) {
            for (int x = 0; x < 64; x += 1) image.setRGB(x, y, color(seed, x, y));
        }
        var bytes = new ByteArrayOutputStream();
        try {
            ImageIO.write(image, "png", bytes);
        } catch (IOException exception) {
            throw new IllegalStateException(exception);
        }
        return new MockMultipartFile("file", name, "image/png", bytes.toByteArray());
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
