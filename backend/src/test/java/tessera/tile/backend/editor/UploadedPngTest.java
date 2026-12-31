package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Stream;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tessera.tile.backend.editor.tileset.DestructionEffects;
import tessera.tile.backend.editor.tileset.NpcUsage;
import tessera.tile.backend.editor.tileset.SpritePartUsage;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.assets.AssetStorageConfig;
import tessera.tile.backend.assets.AssetStorageProperties;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileRegionRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.TilesetEntity;

/** Asset import and composed tilesets accept the same uploads. */
class UploadedPngTest {
    private static final int HALF_RED = 0x80ff0000;

    @TempDir Path root;
    private final EditorAccessService access = mock();
    private final AssetImportRepository imports = mock();
    private final TileRegionRequest region = new TileRegionRequest("tile", 0, 0, 16, 16, null, null, false, null, null, null);
    private AssetImportService importService;
    private TilesetService tilesetService;
    private TilesetEntity sheet;

    @BeforeEach
    void setUp() {
        TransactionSynchronizationManager.initSynchronization();
        var properties = new AssetStorageProperties();
        properties.setBasePath(root.toString());
        var project = new ProjectEntity();
        ReflectionTestUtils.setField(project, "id", 1L);
        TilesetRepository tilesets = mock();
        when(access.requireOwnedProject(1L, "alex")).thenReturn(project);
        when(imports.save(any())).thenAnswer(call -> call.getArgument(0));
        when(tilesets.save(any())).thenAnswer(call -> {
            sheet = call.getArgument(0);
            return sheet;
        });
        importService = new AssetImportService(
                imports, mock(), mock(), tilesets, mock(), access, properties);
        tilesetService = new TilesetService(tilesets, mock(), mock(), access,
                new TilesetImageStorage(new AssetStorageConfig(properties)), mock(), mock(), mock(), mock(), new SpriteReferences(tilesets), mock(EnemyTypeUsage.class), mock(NpcUsage.class), mock(SoundReferences.class), mock(DestructionEffects.class), mock(SpritePartUsage.class));
        tilesetService.createTileset(1L, "alex",
                new TilesetRequest("Sheet", null, null, null, null, null, null, null, null, null, null));
        when(access.requireOwnedTileset(2L, "alex")).thenReturn(sheet);
    }

    @AfterEach
    void endTransaction() {
        TransactionSynchronizationManager.clearSynchronization();
    }

    static Stream<MockMultipartFile> unsupported() throws IOException {
        byte[] png = image("png", BufferedImage.TYPE_INT_ARGB);
        return Stream.of(
                upload("renamed.png", "image/png", image("jpg", BufferedImage.TYPE_INT_RGB)),
                upload("renamed.png", "image/jpeg", image("gif", BufferedImage.TYPE_INT_RGB)),
                upload("random.png", "image/png", new byte[] {4, 8, 15, 16, 23, 42}),
                upload("header-only.png", "image/png", Arrays.copyOf(png, 8)),
                upload("truncated.png", "image/png", Arrays.copyOf(png, png.length / 2)));
    }

    @ParameterizedTest
    @MethodSource("unsupported")
    void rejectsOtherContentBeforeStoringAnything(MockMultipartFile file) throws IOException {
        String imageUrl = sheet.getImageUrl();
        long filesBefore = storedFiles();

        assertThatIllegalArgumentException().isThrownBy(
                () -> importService.createImport(1L, "alex", "Import", AssetType.ENVIRONMENT, file));
        assertThatIllegalArgumentException().isThrownBy(
                () -> tilesetService.addTiles(2L, "alex", file, List.of(region)));
        assertThatIllegalArgumentException().isThrownBy(
                () -> tilesetService.restitchTile(2L, 0, 0, "alex", file, region));

        verifyNoInteractions(imports);
        assertThat(sheet.getImageUrl()).isEqualTo(imageUrl);
        assertThat(sheet.getTileMap()).isEmpty();
        assertThat(storedFiles()).isEqualTo(filesBefore);
    }

    @Test
    void acceptsTransparentPngsWithAWrongMimeType() throws IOException {
        var file = upload("tiles.png", "image/jpeg", image("png", BufferedImage.TYPE_INT_ARGB));

        var imported = importService.createImport(1L, "alex", "Import", AssetType.ENVIRONMENT, file);
        assertThat(pixel(imported.tiles().getFirst().imageUrl())).isEqualTo(HALF_RED);

        tilesetService.addTiles(2L, "alex", file, List.of(region));
        assertThat(pixel(sheet.getImageUrl())).isEqualTo(HALF_RED);
        tilesetService.restitchTile(2L, 0, 0, "alex", file, region);
        assertThat(pixel(sheet.getImageUrl())).isEqualTo(HALF_RED);
    }

    private int pixel(String url) throws IOException {
        return ImageIO.read(root.resolve(url.substring("/assets/".length())).toFile()).getRGB(0, 0);
    }

    private long storedFiles() throws IOException {
        try (var files = Files.walk(root)) {
            return files.count();
        }
    }

    private static MockMultipartFile upload(String name, String contentType, byte[] bytes) {
        return new MockMultipartFile("file", name, contentType, bytes);
    }

    private static byte[] image(String format, int type) throws IOException {
        var image = new BufferedImage(16, 16, type);
        for (int i = 0; i < 256; i += 1) image.setRGB(i % 16, i / 16, HALF_RED);
        var bytes = new ByteArrayOutputStream();
        assertThat(ImageIO.write(image, format, bytes)).isTrue();
        return bytes.toByteArray();
    }
}
