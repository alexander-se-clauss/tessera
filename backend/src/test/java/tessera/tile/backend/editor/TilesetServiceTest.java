package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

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
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import tessera.tile.backend.editor.tileset.DestructionEffects;
import tessera.tile.backend.editor.tileset.NpcUsage;
import tessera.tile.backend.editor.tileset.SpritePartUsage;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.assets.AssetStorageConfig;
import tessera.tile.backend.assets.AssetStorageProperties;
import tessera.tile.backend.common.NotFoundException;
import tessera.tile.backend.editor.EditorDtos.*;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.TilesetEntity;
import tessera.tile.backend.editor.tileset.TilesetDtos.*;

class TilesetServiceTest {
    private static final int RED = 0xffff0000;
    private static final int BLUE = 0xff0000ff;
    private final EditorAccessService access = mock(EditorAccessService.class);
    private final AssetAccessService assetAccess = mock(AssetAccessService.class);
    private final TilesetRepository repository = mock(TilesetRepository.class);
    private final TilesetRequest defaults = new TilesetRequest(" Sheet ", null, null, null,
            null, null, null, null, null, null, null);
    private final TileRegionRequest red = region(0);
    private TilesetService service;
    private TilesetImageStorage storage;
    private MockMultipartFile png;
    private long nextId;
    @TempDir Path root;

    @BeforeEach
    void setup() throws IOException {
        var properties = new AssetStorageProperties();
        properties.setBasePath(root.toString());
        storage = new TilesetImageStorage(new AssetStorageConfig(properties));
        service = new TilesetService(repository, mock(TilesetTileRepository.class),
                mock(TileGroupRepository.class),
                access, storage, assetAccess, mock(ObjectTypeRepository.class), mock(ObjectTypeUsage.class), mock(SourceImageService.class), new SpriteReferences(repository), mock(EnemyTypeUsage.class), mock(NpcUsage.class), mock(SoundReferences.class), mock(DestructionEffects.class), mock(SpritePartUsage.class));
        var project = new ProjectEntity();
        ReflectionTestUtils.setField(project, "id", 7L);
        when(access.requireOwnedProject(7L, "owner")).thenReturn(project);
        when(repository.save(any(TilesetEntity.class))).thenAnswer(call -> {
            TilesetEntity sheet = call.getArgument(0);
            if (sheet.getId() == null) {
                ReflectionTestUtils.setField(sheet, "id", ++nextId);
                when(access.requireOwnedTileset(sheet.getId(), "owner")).thenReturn(sheet);
            }
            return sheet;
        });
        var image = new BufferedImage(2, 1, BufferedImage.TYPE_INT_ARGB);
        image.setRGB(0, 0, RED);
        image.setRGB(1, 0, BLUE);
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(image, "png", bytes);
        png = new MockMultipartFile("source", bytes.toByteArray());
    }

    private TileRegionRequest region(int x) {
        return new TileRegionRequest("tile", x, 0, 1, 1, null, null, false, null, null, null);
    }

    private TileRegionRequest animation() {
        return new TileRegionRequest("anim", 0, 0, 1, 1, null, null, true, 100, List.of(
                new TileFrameRequest(0, 0, 1, 1, null, null, null),
                new TileFrameRequest(1, 0, 1, 1, null, null, null)), null);
    }

    private TilesetResponse create() {
        return service.createTileset(7L, "owner", defaults);
    }

    /** A tileset with the empty group "ground". */
    private TilesetResponse createWithGroup() {
        return service.updateTilesetGroups(create().id(), "owner",
                List.of(Map.of("id", "ground", "name", "Ground", "tiles", List.of())));
    }

    private BufferedImage pixels(String url) {
        return storage.read(url);
    }

    private TilesetRequest withImage(String url) {
        return new TilesetRequest("Sheet", url, null, null, null, null, null, null, null, null, null);
    }

    @Test
    void rejectsStoredImagesOfOtherUsers() {
        String foreign = "/assets/projects/9/tilesets/a.png";
        assertThatThrownBy(() -> service.createTileset(7L, "owner", withImage(foreign)))
                .isInstanceOf(AccessDeniedException.class);
        long id = create().id();
        assertThatThrownBy(() -> service.updateTileset(id, "owner", withImage(foreign)))
                .isInstanceOf(AccessDeniedException.class);

        when(assetAccess.canRead(foreign, "owner")).thenReturn(true);
        assertThat(service.updateTileset(id, "owner", withImage(foreign)).imageUrl()).isEqualTo(foreign);
    }

    @Test
    void keepsItsOwnImageAndAcceptsDataUrls() {
        var sheet = create();
        assertThat(service.updateTileset(sheet.id(), "owner", withImage(sheet.imageUrl())).imageUrl())
                .isEqualTo(sheet.imageUrl());
        assertThat(service.createTileset(7L, "owner", withImage("data:image/png;base64,AA==")).imageUrl())
                .isEqualTo("data:image/png;base64,AA==");
    }

    @Test
    void readsOnlyImagesInsideTheStorage() throws IOException {
        var secret = new BufferedImage(1, 1, BufferedImage.TYPE_INT_ARGB);
        secret.setRGB(0, 0, RED);
        Path outside = root.resolve("outside.png");
        ImageIO.write(secret, "png", outside.toFile());
        var properties = new AssetStorageProperties();
        properties.setBasePath(root.resolve("base").toString());
        var nested = new TilesetImageStorage(new AssetStorageConfig(properties));

        for (String url : List.of("/assets/../outside.png", "../outside.png", outside.toString())) {
            assertThatThrownBy(() -> nested.read(url)).as(url).isInstanceOf(ResponseStatusException.class);
        }
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void unreadableImagesStopEveryEditWithoutChanges(boolean corrupt) throws IOException {
        createWithGroup();
        createWithGroup();
        service.assignTileToTilesetGroup(1L, "ground", "owner", png, red);
        service.assignTileToTilesetGroup(2L, "ground", "owner", png, red);
        var broken = service.getTileset(1L, "owner");
        var intact = service.getTileset(2L, "owner");
        Path file = root.resolve(broken.imageUrl().substring("/assets/".length()));
        if (corrupt) Files.write(file, new byte[] {1, 2, 3});
        else Files.delete(file);
        var filesBefore = storedFiles();

        List<org.assertj.core.api.ThrowableAssert.ThrowingCallable> edits = List.of(
                () -> service.addTiles(1L, "owner", png, List.of(red)),
                () -> service.removeTile(1L, 0, 0, "owner"),
                () -> service.restitchTile(1L, 0, 0, "owner", png, red),
                () -> service.moveTileToTilesetGroup(1L, "ground", 0, 0, "owner", new MoveTileRequest(2L, "ground", false)),
                () -> service.moveTileToTilesetGroup(2L, "ground", 0, 0, "owner", new MoveTileRequest(1L, "ground", false)));
        edits.forEach(edit -> assertThatThrownBy(edit).isInstanceOfSatisfying(ResponseStatusException.class,
                error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT)));

        assertThat(service.getTileset(1L, "owner")).isEqualTo(broken);
        assertThat(service.getTileset(2L, "owner")).isEqualTo(intact);
        assertThat(storedFiles()).isEqualTo(filesBefore);
    }

    @Test
    void imagesStoredElsewhereAreNotReplaced() {
        String url = "data:image/png;base64,AA==";
        long id = service.createTileset(7L, "owner", withImage(url)).id();
        assertThatThrownBy(() -> service.addTiles(id, "owner", png, List.of(red)))
                .isInstanceOf(ResponseStatusException.class);
        assertThat(service.getTileset(id, "owner").imageUrl()).isEqualTo(url);
    }

    private List<Path> storedFiles() throws IOException {
        try (var files = Files.walk(root)) {
            return files.filter(Files::isRegularFile).sorted().toList();
        }
    }

    @Test
    void createAndUpdate() {
        var sheet = create();
        assertThat(sheet.name()).isEqualTo("Sheet");
        assertThat(sheet.assetType()).isEqualTo(AssetType.ENVIRONMENT);
        assertThat(sheet.type()).isEqualTo("background");
        assertThat(sheet.metadata()).isEmpty();
        assertThat(List.of(sheet.tileWidth(), sheet.tileHeight(), sheet.columns(), sheet.rows(),
                sheet.composedWidth(), sheet.composedHeight(), sheet.margin(), sheet.spacing()))
                .containsExactly(16, 16, 16, 1, 256, 16, 0, 0);
        var updated = service.updateTileset(1L, "owner", new TilesetRequest("New", null, null,
                "OBJECT", 8, 8, null, 3, null, null, Map.of("key", 42)));
        assertThat(updated.type()).isEqualTo("object");
        assertThat(updated.metadata()).containsEntry("key", 42);
        assertThat(updated.imageUrl()).isEqualTo(sheet.imageUrl());
        assertThat(updated.composedHeight()).isEqualTo(24);
    }

    @Test
    void addClipsInvalidRegionsAndRestitchReplacesPixels() {
        create();
        var blocked = new TileRegionRequest("masked", 0, 0, 2, 1, List.of(" FF0000 "), null, false, null, null, null);
        var result = service.addTiles(1L, "owner", png, List.of(blocked, region(99)));
        var sheet = service.getTileset(1L, "owner");
        assertThat(result.addedTiles().getLast().col()).isOne();
        assertThat(sheet.tileMap()).containsOnlyKeys("0,0", "1,0");
        var image = pixels(sheet.imageUrl());
        assertThat(image.getRGB(0, 0)).isEqualTo(RED);
        assertThat(image.getRGB(15, 0)).isEqualTo(BLUE);
        assertThat(metadata(sheet, "0,0")).containsEntry("blockedColors", List.of(" FF0000 ")).doesNotContainKey("deletedPixels");
        assertThat(image.getRGB(16, 0)).isZero();
        var replaced = service.restitchTile(1L, 0, 0, "owner", png, red);
        assertThat(pixels(replaced.imageUrl()).getRGB(15, 0)).isEqualTo(RED);
        assertThat(metadata(replaced, "0,0")).doesNotContainKey("blockedColors");
        var outside = service.restitchTile(1L, 0, 0, "owner", png, region(-1));
        assertThat(pixels(outside.imageUrl()).getRGB(0, 0)).isZero();
    }

    @Test
    void reusedSlotDoesNotInheritDeletedCollisionSettings() {
        createWithGroup();
        service.addTiles(1L, "owner", png, List.of(red, red));
        service.updateTilesetGroups(1L, "owner", List.of(Map.of(
                "id", "ground", "tiles", List.of("0,0", "1,0"),
                "tileRefs", List.of(Map.of("tileId", 1), Map.of("tileId", 2)),
                "metadata", Map.of("tileOverrides", Map.of("1", Map.of("solid", true), "2", Map.of("solid", false))))));
        service.removeTile(1L, 0, 0, "owner");
        var group = service.assignTileToTilesetGroup(1L, "ground", "owner", png, red).groups().getFirst();
        assertThat(group).containsEntry("tiles", List.of("1,0", "0,0"))
                .containsEntry("tileRefSlots", List.of("1,0"))
                .containsEntry("tileRefs", List.of(Map.of("tileId", 2)))
                .containsEntry("metadata", Map.of("tileOverrides", Map.of("2", Map.of("solid", false))));
    }

    @Test
    void removingATileKeepsThePositionsOfTheOthers() {
        createWithGroup();
        service.addTiles(1L, "owner", png, List.of(red, red, red));
        var third = Map.of("tileId", 3, "x", 1, "y", 1);
        service.updateTilesetGroups(1L, "owner", List.of(Map.of(
                "id", "ground", "tiles", List.of("0,0", "1,0", "2,0"),
                "tileRefs", List.of(Map.of("tileId", 1, "x", 0, "y", 0), Map.of("tileId", 2, "x", 1, "y", 0), third))));
        service.removeTile(1L, 1, 0, "owner");
        var group = service.removeTile(1L, 0, 0, "owner").groups().getFirst();
        assertThat(group).containsEntry("tiles", List.of("2,0")).containsEntry("tileRefs", List.of(third));
    }

    /** The group "ground" with the tiles 1 and 2 in the slots 0,0 and 1,0. */
    private List<Map<String, Object>> groupWithSettings(Map<String, Object> settingsOfFirstTile) {
        return List.of(Map.of("id", "ground", "tiles", List.of("0,0", "1,0"),
                "tileRefs", List.of(Map.of("tileId", 1), Map.of("tileId", 2)),
                "metadata", Map.of("tileOverrides", Map.of("1", settingsOfFirstTile, "2", Map.of("solid", true)))));
    }

    @Test
    void savesDeletedPixelsWithTheSlotAndRestoresThem() {
        create();
        var before = service.addTiles(1L, "owner", png, List.of(red, region(1))).composedImageUrl();

        var deleted = service.updateTilesetGroups(1L, "owner", groupWithSettings(
                Map.of("deletedPixels", List.of("0,0"), "blockedColors", List.of("#ff0000"))));
        assertThat(metadata(deleted, "0,0")).containsEntry("animated", false)
                .containsEntry("deletedPixels", List.of("0,0")).containsEntry("blockedColors", List.of("#ff0000"));
        assertThat(metadata(deleted, "1,0")).doesNotContainKeys("deletedPixels", "blockedColors");

        var unrelated = service.updateTilesetGroups(1L, "owner", groupWithSettings(Map.of("solid", true)));
        assertThat(unrelated.tileMap()).isEqualTo(deleted.tileMap());

        var restored = service.updateTilesetGroups(1L, "owner", groupWithSettings(
                Map.of("deletedPixels", List.of(), "blockedColors", List.of())));
        assertThat(metadata(restored, "0,0")).doesNotContainKeys("deletedPixels", "blockedColors");
        assertThat(restored.imageUrl()).isEqualTo(before);
        assertThat(pixels(restored.imageUrl()).getRGB(0, 0)).isEqualTo(RED);
    }

    @Test
    void savesReactionsToContactsAndRejectsInvalidOnes() {
        createWithGroup();
        service.addTiles(1L, "owner", png, List.of(red, red));
        Map<String, Object> reactions = Map.of("hitPoints", 2, "responses", List.of(Map.of("contactTag", "blade", "type", "damage")));
        var saved = service.updateTilesetGroups(1L, "owner", groupWithSettings(Map.of("contactReactions", reactions)));
        assertThat(saved.groups().getFirst()).extracting("metadata.tileOverrides.1.contactReactions").isEqualTo(reactions);

        var invalid = groupWithSettings(Map.of("contactReactions", Map.of("hitPoints", 0, "responses", List.of())));
        assertThatThrownBy(() -> service.updateTilesetGroups(1L, "owner", invalid)).hasMessageContaining("Hit points");
    }

    @Test
    void savesDropsAndRejectsInvalidOnes() {
        createWithGroup();
        service.addTiles(1L, "owner", png, List.of(red, red));
        Map<String, Object> drops = Map.of("heart", 25, "rupee1", 6, "rupee5", 3, "rupee10", 1);
        var saved = service.updateTilesetGroups(1L, "owner", groupWithSettings(Map.of("drops", drops)));
        assertThat(saved.groups().getFirst()).extracting("metadata.tileOverrides.1.drops").isEqualTo(drops);

        var invalid = groupWithSettings(Map.of("drops", Map.of("heart", 101, "rupee1", 0, "rupee5", 0, "rupee10", 0)));
        assertThatThrownBy(() -> service.updateTilesetGroups(1L, "owner", invalid)).hasMessageContaining("whole percentages");
    }

    @Test
    void ignoresSettingsWhoseSlotIsUnknown() {
        createWithGroup();
        var before = service.addTiles(1L, "owner", png, List.of(red)).addedTiles();
        assertThat(before).hasSize(1);
        var overrides = Map.of("tileOverrides", Map.of("1", Map.of("deletedPixels", List.of("0,0"))));
        var sheet = service.updateTilesetGroups(1L, "owner", List.of(
                Map.of("id", "ground", "tiles", List.of("0,0"), "metadata", overrides),
                Map.of("id", "unpaired", "tiles", List.of("0,0"), "tileRefs", List.of(), "metadata", overrides),
                Map.of("id", "gone", "tiles", List.of("9,9"), "tileRefs", List.of(Map.of("tileId", 1)), "metadata", overrides)));
        assertThat(sheet.tileMap()).containsOnlyKeys("0,0");
        assertThat(metadata(sheet, "0,0")).doesNotContainKey("deletedPixels");
    }

    @Test
    void movesTheSettingsOfAllFramesToAnotherTileset() {
        createWithGroup();
        var animation = new TileRegionRequest("anim", 0, 0, 1, 1, null, null, true, 100, List.of(
                new TileFrameRequest(0, 0, 1, 1, List.of("#ff0000"), null, null),
                new TileFrameRequest(1, 0, 1, 1, null, List.of("1,2"), null)), null);
        service.assignTileToTilesetGroup(1L, "ground", "owner", png, animation);
        createWithGroup();

        var target = service.moveTileToTilesetGroup(1L, "ground", 0, 0, "owner", new MoveTileRequest(2L, "ground", false));

        assertThat(row(target)).startsWith(RED, BLUE);
        assertThat(metadata(target, "0,0")).containsEntry("blockedColors", List.of("#ff0000"));
        assertThat(metadata(target, "1,0")).containsEntry("deletedPixels", List.of("1,2")).doesNotContainKey("blockedColors");
    }

    /** Red at 0,0, an animation in the slots 1,0 and 3,0, and blue at 2,0. */
    private void createWithSplitAnimation() {
        createWithGroup();
        service.addTiles(1L, "owner", png, List.of(red, red, region(1)));
        service.removeTile(1L, 1, 0, "owner");
        service.assignTileToTilesetGroup(1L, "ground", "owner", png, animation());
    }

    @Test
    void removalFreesAllFramesForReuse() {
        createWithSplitAnimation();
        service.updateTilesetGroups(1L, "owner", List.of(Map.of("id", "ground", "tiles", List.of("0,0", "1,0", "3,0"))));

        var sheet = service.removeTileFromTilesetGroup(1L, "ground", 1, 0, "owner");
        assertThat(sheet.tileMap()).containsOnlyKeys("0,0", "2,0");
        assertThat(sheet.groups().getFirst()).containsEntry("tiles", List.of("0,0"));
        assertThat(row(sheet)).containsExactly(RED, 0, BLUE, 0);

        var added = service.addTiles(1L, "owner", png, List.of(animation())).addedTiles().getFirst();
        assertThat(added.frameSlots()).containsExactly(Map.of("col", 1, "row", 0), Map.of("col", 3, "row", 0));
        assertThat(row(service.getTileset(1L, "owner"))).containsExactly(RED, RED, BLUE, BLUE);
    }

    @Test
    void removalKeepsATileThatReusedAFrameSlot() {
        createWithSplitAnimation();
        service.removeTile(1L, 3, 0, "owner");
        service.addTiles(1L, "owner", png, List.of(red));

        var sheet = service.removeTile(1L, 1, 0, "owner");
        assertThat(sheet.tileMap()).containsOnlyKeys("0,0", "2,0", "3,0");
        assertThat(row(sheet)).containsExactly(RED, 0, BLUE, RED);
    }

    @Test
    void removalFreesLegacyContiguousFrames() {
        create();
        service.addTiles(1L, "owner", png, List.of(red, red, red, region(1)));
        access.requireOwnedTileset(1L, "owner").setTileMap(Map.of(
                "0,0", Map.of("animated", true, "frameCount", 3), "1,0", Map.of(), "2,0", Map.of(), "3,0", Map.of()));

        var sheet = service.removeTile(1L, 0, 0, "owner");
        assertThat(sheet.tileMap()).containsOnlyKeys("3,0");
        assertThat(row(sheet)).containsExactly(0, 0, 0, BLUE);
    }

    /** One pixel of each of the first four slots. */
    private List<Integer> row(TilesetResponse sheet) {
        var image = pixels(sheet.imageUrl());
        return java.util.stream.IntStream.range(0, 4).map(col -> image.getRGB(col * 16, 0)).boxed().toList();
    }

    @Test
    void groupLifecycle() {
        assertThat(create().groups()).isEmpty();
        var group = service.createTilesetGroup(1L, "owner",
                new TilesetGroupRequest("Grass", null, null, null, null, null)).groups().getLast();
        var id = (String) group.get("id");
        assertThat(group).containsEntry("name", "Grass");
        var assigned = service.assignTileToTilesetGroup(1L, id, "owner", png, red);
        assertThat(assigned.groups().getLast()).containsEntry("tiles", List.of("0,0"));
        var updated = service.updateTilesetGroup(1L, id, "owner",
                new TilesetGroupRequest("Water", null, null, null, null, null));
        assertThat(updated.groups().getLast()).containsEntry("name", "Water").containsEntry("tiles", List.of("0,0"));
        var removed = service.removeTileFromTilesetGroup(1L, id, 0, 0, "owner");
        assertThat(removed.groups().getLast()).containsEntry("tiles", List.of());
        assertThat(removed.tileMap()).isEmpty();
        assertThat(service.deleteTilesetGroup(1L, id, "owner").groups()).isEmpty();
    }

    @Test
    void outdatedReferencesChangeNothing() throws IOException {
        createWithGroup();
        createWithGroup();
        service.updateTilesetGroups(1L, "owner", List.of(
                Map.of("id", "ground", "name", "Ground", "tiles", List.of()),
                Map.of("id", "empty", "name", "Empty", "tiles", List.of())));
        service.assignTileToTilesetGroup(1L, "ground", "owner", png, red);
        service.assignTileToTilesetGroup(2L, "ground", "owner", png, red);
        var source = service.getTileset(1L, "owner");
        var target = service.getTileset(2L, "owner");
        var filesBefore = storedFiles();

        Map<String, List<org.assertj.core.api.ThrowableAssert.ThrowingCallable>> changes = Map.of(
                "group no longer exists", List.of(
                        () -> service.assignTileToTilesetGroup(1L, "missing", "owner", png, red),
                        () -> service.removeTileFromTilesetGroup(1L, "missing", 0, 0, "owner"),
                        () -> move("missing", 0, 2L, "ground", false),
                        () -> move("ground", 0, 2L, "missing", false),
                        () -> move("ground", 0, 2L, "missing", true),
                        () -> move("ground", 0, 1L, "missing", false)),
                "no longer belongs to the group \"Empty\"", List.of(
                        () -> service.removeTileFromTilesetGroup(1L, "empty", 0, 0, "owner"),
                        () -> move("empty", 0, 2L, "ground", false),
                        () -> move("empty", 0, 1L, "ground", false)),
                "tile no longer exists", List.of(
                        () -> service.removeTileFromTilesetGroup(1L, "ground", 5, 0, "owner"),
                        () -> move("ground", 5, 2L, "ground", false)));
        changes.forEach((message, calls) -> calls.forEach(call -> assertThatThrownBy(call)
                .isInstanceOf(NotFoundException.class).hasMessageContaining(message)));

        assertThat(service.getTileset(1L, "owner")).isEqualTo(source);
        assertThat(service.getTileset(2L, "owner")).isEqualTo(target);
        assertThat(storedFiles()).isEqualTo(filesBefore);
    }

    private TilesetResponse move(String sourceGroup, int col, Long targetId, String targetGroup, boolean duplicate) {
        return service.moveTileToTilesetGroup(1L, sourceGroup, col, 0, "owner", new MoveTileRequest(targetId, targetGroup, duplicate));
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void movesAndDuplicatesAllFrames(boolean duplicate) {
        createWithSplitAnimation();
        var before = service.getTileset(1L, "owner");
        createWithGroup();
        service.addTiles(2L, "owner", png, List.of(red, red, red));
        service.removeTile(2L, 0, 0, "owner");

        service.moveTileToTilesetGroup(1L, "ground", 1, 0, "owner", new MoveTileRequest(2L, "ground", duplicate));

        var target = service.getTileset(2L, "owner");
        assertThat(target.tileMap()).containsOnlyKeys("0,0", "1,0", "2,0", "3,0");
        assertThat(row(target)).containsExactly(RED, RED, RED, BLUE);
        assertThat(target.groups().getFirst()).containsEntry("tiles", List.of("0,0"));
        assertThat(metadata(target, "0,0"))
                .containsEntry("animated", true)
                .containsEntry("frameCount", 2)
                .containsEntry("frameDuration", 100)
                .containsEntry("frameSlots", List.of(Map.of("col", 0, "row", 0), Map.of("col", 3, "row", 0)));
        assertThat(metadata(target, "3,0")).containsEntry("animated", false).doesNotContainKey("frameSlots");

        var source = service.getTileset(1L, "owner");
        if (duplicate) {
            assertThat(source).isEqualTo(before);
        } else {
            assertThat(source.tileMap()).containsOnlyKeys("0,0", "2,0");
            assertThat(row(source)).containsExactly(RED, 0, BLUE, 0);
            assertThat(source.groups().getFirst()).containsEntry("tiles", List.of());
        }

        // The moved frames belong together, so removing the tile frees all of them.
        assertThat(service.removeTile(2L, 0, 0, "owner").tileMap()).containsOnlyKeys("1,0", "2,0");
    }

    @Test
    void movingKeepsATileThatReusedAFrameSlot() {
        createWithSplitAnimation();
        service.removeTile(1L, 3, 0, "owner");
        service.addTiles(1L, "owner", png, List.of(red));
        createWithGroup();
        service.moveTileToTilesetGroup(1L, "ground", 1, 0, "owner", new MoveTileRequest(2L, "ground", false));

        var source = service.getTileset(1L, "owner");
        assertThat(source.tileMap()).containsOnlyKeys("0,0", "2,0", "3,0");
        assertThat(row(source)).containsExactly(RED, 0, BLUE, RED);
    }

    @Test
    void movesLegacyContiguousFramesAndGrowsTheTarget() {
        createWithGroup();
        service.addTiles(1L, "owner", png, List.of(red, region(1)));
        access.requireOwnedTileset(1L, "owner").setTileMap(Map.of(
                "0,0", Map.of("animated", true, "frameCount", 2, "frameDuration", 80), "1,0", Map.of()));
        service.updateTilesetGroups(1L, "owner", List.of(Map.of("id", "ground", "tiles", List.of("0,0"))));
        createWithGroup();
        service.addTiles(2L, "owner", png, java.util.Collections.nCopies(15, red));

        var target = service.moveTileToTilesetGroup(1L, "ground", 0, 0, "owner", new MoveTileRequest(2L, "ground", false));
        assertThat(target.rows()).isEqualTo(2);
        assertThat(metadata(target, "15,0"))
                .containsEntry("frameDuration", 80)
                .containsEntry("frameSlots", List.of(Map.of("col", 15, "row", 0), Map.of("col", 0, "row", 1)));
        assertThat(pixels(target.imageUrl()).getRGB(15 * 16, 0)).isEqualTo(RED);
        assertThat(pixels(target.imageUrl()).getRGB(0, 16)).isEqualTo(BLUE);
        assertThat(service.getTileset(1L, "owner").tileMap()).isEmpty();
    }

    @Test
    void keepsTheFirstFrameOfAnimationsThatOlderVersionsMoved() {
        createWithGroup();
        service.addTiles(1L, "owner", png, List.of(region(1), red, red));
        access.requireOwnedTileset(1L, "owner").setTileMap(Map.of(
                "0,0", Map.of("animated", true, "frameCount", 2, "sourceRef", "moved/9/1,0",
                        "frameSlots", List.of(Map.of("col", 1, "row", 0), Map.of("col", 2, "row", 0))),
                "1,0", Map.of("sourceRef", "upload/a/0"), "2,0", Map.of("sourceRef", "upload/b/0")));
        service.updateTilesetGroups(1L, "owner", List.of(Map.of("id", "ground", "tiles", List.of("0,0"))));
        createWithGroup();

        var target = service.moveTileToTilesetGroup(1L, "ground", 0, 0, "owner", new MoveTileRequest(2L, "ground", false));
        assertThat(pixels(target.imageUrl()).getRGB(0, 0)).isEqualTo(BLUE);
        assertThat(service.getTileset(1L, "owner").tileMap()).containsOnlyKeys("1,0", "2,0");
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> metadata(TilesetResponse sheet, String slot) {
        return (Map<String, Object>) sheet.tileMap().get(slot);
    }

    @Test
    void moveWithinOneTilesetChangesOnlyTheGroups() {
        create();
        service.updateTilesetGroups(1L, "owner", List.of(
                Map.of("id", "other", "tiles", List.of()), Map.of("id", "ground", "tiles", List.of())));
        var before = service.assignTileToTilesetGroup(1L, "ground", "owner", png, animation());

        service.moveTileToTilesetGroup(1L, "ground", 0, 0, "owner", new MoveTileRequest(1L, "other", false));
        var moved = service.getTileset(1L, "owner");
        assertThat(moved.groups().getFirst()).containsEntry("id", "other").containsEntry("tiles", List.of("0,0"));
        assertThat(moved.groups().getLast()).containsEntry("id", "ground").containsEntry("tiles", List.of());
        assertThat(moved.tileMap()).isEqualTo(before.tileMap());
        assertThat(moved.imageUrl()).isEqualTo(before.imageUrl());
        assertThat(pixels(moved.imageUrl()).getRGB(0, 0)).isEqualTo(RED);
        assertThat(pixels(moved.imageUrl()).getRGB(16, 0)).isEqualTo(BLUE);

        var unchanged = service.moveTileToTilesetGroup(1L, "other", 0, 0, "owner", new MoveTileRequest(1L, "other", false));
        assertThat(unchanged.groups()).isEqualTo(moved.groups());
    }

    @Test
    void moveWithinOneTilesetCleansOnlyTheSourceReference() {
        createWithGroup();
        service.addTiles(1L, "owner", png, List.of(red));
        var refs = List.of(Map.of("tileId", 1, "x", 0, "y", 0));
        var metadata = Map.of("tileOverrides", Map.of("1", Map.of("solid", true)));
        Map<String, Object> shared = Map.of("id", "shared", "tiles", List.of("0,0"),
                "tileRefs", refs, "metadata", metadata);
        service.updateTilesetGroups(1L, "owner", List.of(
                Map.of("id", "ground", "tiles", List.of("0,0"), "tileRefs", refs, "metadata", metadata),
                Map.of("id", "target", "tiles", List.of()), shared));

        var moved = service.moveTileToTilesetGroup(1L, "ground", 0, 0, "owner", new MoveTileRequest(1L, "target", false));

        assertThat(moved.groups().getFirst()).containsEntry("tiles", List.of())
                .containsEntry("tileRefs", List.of())
                .containsEntry("metadata", Map.of("tileOverrides", Map.of()));
        assertThat(moved.groups().get(1)).containsEntry("tiles", List.of("0,0"));
        assertThat(moved.groups().getLast()).isEqualTo(shared);
    }

    @Test
    void duplicateWithinOneTilesetUsesASecondSlot() {
        createWithGroup();
        service.assignTileToTilesetGroup(1L, "ground", "owner", png, red);
        var result = service.moveTileToTilesetGroup(1L, "ground", 0, 0, "owner", new MoveTileRequest(1L, "ground", true));
        assertThat(result.tileMap()).containsOnlyKeys("0,0", "1,0");
        assertThat(result.groups().getFirst()).containsEntry("tiles", List.of("0,0", "1,0"));
        assertThat(pixels(result.imageUrl()).getRGB(0, 0)).isEqualTo(RED);
        assertThat(pixels(result.imageUrl()).getRGB(16, 0)).isEqualTo(RED);
    }

    @Test
    void everyOperationPropagatesOwnershipDenial() {
        var denial = new SecurityException();
        when(access.requireOwnedProject(7L, "x")).thenThrow(denial);
        when(access.requireOwnedTileset(1L, "x")).thenThrow(denial);
        List<org.assertj.core.api.ThrowableAssert.ThrowingCallable> calls = List.of(
                () -> service.listTilesets(7L, "x"),
                () -> service.createTileset(7L, "x", defaults),
                () -> service.getTileset(1L, "x"),
                () -> service.updateTileset(1L, "x", defaults),
                () -> service.deleteTileset(1L, "x"),
                () -> service.addTiles(1L, "x", png, List.of(red)),
                () -> service.removeTile(1L, 0, 0, "x"),
                () -> service.restitchTile(1L, 0, 0, "x", png, red),
                () -> service.updateTilesetGroups(1L, "x", List.of()),
                () -> service.createTilesetGroup(1L, "x", null),
                () -> service.updateTilesetGroup(1L, "g", "x", null),
                () -> service.deleteTilesetGroup(1L, "g", "x"),
                () -> service.assignTileToTilesetGroup(1L, "g", "x", png, red),
                () -> service.removeTileFromTilesetGroup(1L, "g", 0, 0, "x"),
                () -> service.moveTileToTilesetGroup(1L, "g", 0, 0, "x", new MoveTileRequest(2L, "g", false)));
        calls.forEach(call -> assertThatThrownBy(call).isSameAs(denial));
        verifyNoInteractions(repository);
    }
}
