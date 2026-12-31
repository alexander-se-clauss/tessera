package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;
import tessera.tile.backend.editor.tileset.DestructionEffects;
import tessera.tile.backend.editor.tileset.NpcUsage;
import tessera.tile.backend.editor.tileset.SpritePartUsage;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.assets.AssetStorageConfig;
import tessera.tile.backend.assets.AssetStorageProperties;
import tessera.tile.backend.editor.tileset.TilesetDtos.AddedTileResponse;
import tessera.tile.backend.editor.tileset.TilesetDtos.MoveTileRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.SourceRegion;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileFrameRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileRegionRequest;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.TilesetEntity;

/** Stored pixels, slots and files after each edit. The sheets have four columns of 2x2 px tiles. */
class TilesetImageEditTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String COLORS = ".RGBW";
    private static final int[] ARGB = {0, 0xffff0000, 0xff00ff00, 0xff0000ff, 0xffffffff};

    @TempDir Path root;
    private final ProjectEntity project = new ProjectEntity();
    private final TilesetRepository repository = mock();
    private final EditorAccessService access = mock();
    private final ObjectTypeUsage usage = mock();
    private final SourceImageService sourceImages = mock();
    private TilesetImageStorage storage;
    private TilesetService service;
    private MockMultipartFile png;

    @BeforeEach
    void setUp() throws IOException {
        var properties = new AssetStorageProperties();
        properties.setBasePath(root.toString());
        storage = spy(new TilesetImageStorage(new AssetStorageConfig(properties)));
        service = new TilesetService(
                repository, mock(), mock(), access, storage, mock(), mock(), usage, sourceImages, new SpriteReferences(repository), mock(EnemyTypeUsage.class), mock(NpcUsage.class), mock(SoundReferences.class), mock(DestructionEffects.class), mock(SpritePartUsage.class));
        ReflectionTestUtils.setField(project, "id", 7L);
        when(repository.save(any())).thenAnswer(call -> call.getArgument(0));
        png = png("RGBW");
    }

    private static BufferedImage image(String... rows) {
        var image = new BufferedImage(rows[0].length(), rows.length, BufferedImage.TYPE_INT_ARGB);
        for (int y = 0; y < rows.length; y += 1) {
            for (int x = 0; x < rows[y].length(); x += 1) image.setRGB(x, y, ARGB[COLORS.indexOf(rows[y].charAt(x))]);
        }
        return image;
    }

    private static MockMultipartFile png(String... rows) throws IOException {
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(image(rows), "png", bytes);
        return new MockMultipartFile("source", bytes.toByteArray());
    }

    /** Has the group "a" with the slot 0,0. In the tile map, single quotes stand for double quotes. */
    private TilesetEntity sheet(long id, String tileMap, String... rows) throws IOException {
        var sheet = new TilesetEntity();
        ReflectionTestUtils.setField(sheet, "id", id);
        sheet.setProject(project);
        sheet.setTileWidth(2);
        sheet.setTileHeight(2);
        sheet.setComposedWidth(8);
        sheet.setComposedHeight(rows.length);
        sheet.setColumns(4);
        sheet.setRows(rows.length / 2);
        sheet.setTileMap(JSON.readValue(tileMap.replace('\'', '"'), new TypeReference<>() {}));
        sheet.setEditorGroups(List.of(Map.of("id", "a", "tiles", List.of("0,0"))));
        sheet.setImageUrl(storage.writeImage(7L, "sheet-" + id + ".png", image(rows)));
        clearInvocations(storage);
        when(access.requireOwnedTileset(id, "alex")).thenReturn(sheet);
        return sheet;
    }

    private void assertPixels(TilesetEntity sheet, String... rows) throws IOException {
        var stored = ImageIO.read(file(sheet).toFile());
        List<String> actual = new ArrayList<>();
        for (int y = 0; y < stored.getHeight(); y += 1) {
            var row = new StringBuilder();
            for (int x = 0; x < stored.getWidth(); x += 1) {
                for (int i = 0; i < ARGB.length; i += 1) if (stored.getRGB(x, y) == ARGB[i]) row.append(COLORS.charAt(i));
            }
            actual.add(row.toString());
        }
        assertThat(actual).containsExactly(rows);
    }

    private static void assertTileMap(TilesetEntity sheet, String expected) throws JsonProcessingException {
        assertThat(JSON.readTree(JSON.writeValueAsString(sheet.getTileMap())))
                .isEqualTo(JSON.readTree(expected.replace('\'', '"')));
    }

    private static void assertSize(TilesetEntity sheet, int composedHeight, int rows) {
        assertThat(List.of(sheet.getComposedHeight(), sheet.getRows(), sheet.getColumns()))
                .containsExactly(composedHeight, rows, 4);
    }

    private Path file(TilesetEntity sheet) {
        return root.resolve(sheet.getImageUrl().substring("/assets/".length()));
    }

    private List<Path> files() throws IOException {
        try (var files = Files.walk(root)) {
            return files.filter(Files::isRegularFile).toList();
        }
    }

    private static TileFrameRequest frame(int x) {
        return new TileFrameRequest(x, 0, 1, 1, null, null, null);
    }

    private static TileRegionRequest tile(int x) {
        return new TileRegionRequest("t", x, 0, 1, 1, null, null, false, null, null, null);
    }

    private static TileRegionRequest animation(Integer duration, TileFrameRequest... frames) {
        return new TileRegionRequest("t", 3, 0, 1, 1, null, null, true, duration, List.of(frames), null);
    }

    private static final String ANIMATION = "'0,0':{'sourceRef':'upload/x/0','animated':true,'frameCount':2,'frameDuration':90,"
            + "'frameSlots':[{'col':0,'row':0},{'col':2,'row':0}]},'2,0':{'sourceRef':'upload/x/1','animated':false}";

    @Test
    void addingFillsFreeSlotsInTheOrderOfTheFramesAndGrows() throws IOException {
        var sheet = sheet(1, "{'0,0':{},'2,0':{}}", "WW..WW..", "WW..WW..");
        var response = service.addTiles(1L, "alex", png, List.of(animation(50, frame(2), frame(0), frame(1)), tile(3)));

        assertPixels(sheet, "WWBBWWRR", "WWBBWWRR", "GGWW....", "GGWW....");
        assertSize(sheet, 4, 2);
        assertTileMap(sheet, "{'0,0':{},'2,0':{},'1,0':{'sourceRef':'upload/t/0','animated':true,'frameCount':3,'frameDuration':50,"
                + "'frameSlots':[{'col':1,'row':0},{'col':3,'row':0},{'col':0,'row':1}]},"
                + "'3,0':{'sourceRef':'upload/t/1','animated':false},'0,1':{'sourceRef':'upload/t/2','animated':false},"
                + "'1,1':{'sourceRef':'upload/t/0','animated':false}}");
        assertThat(sheet.getTileMap().keySet()).containsExactly("0,0", "2,0", "1,0", "3,0", "0,1", "1,1");
        assertThat(((Map<?, ?>) sheet.getTileMap().get("1,0")).keySet().stream().map(String::valueOf))
                .containsExactly("sourceRef", "animated", "frameCount", "frameDuration", "frameSlots");
        assertThat(response.addedTiles()).containsExactly(
                new AddedTileResponse("t", 1, 0, List.of(
                        Map.of("col", 1, "row", 0), Map.of("col", 3, "row", 0), Map.of("col", 0, "row", 1))),
                new AddedTileResponse("t", 1, 1, List.of(Map.of("col", 1, "row", 1))));
        assertThat(List.of(response.newComposedHeight(), response.newRows())).containsExactly(4, 2);
        assertThat(response.composedImageUrl()).isEqualTo(sheet.getImageUrl());
    }

    @ParameterizedTest
    @CsvSource(value = {"null, 120", "0, 120", "-1, 120", "1, 1"}, nullValues = "null")
    void anAddedAnimationWithOneFrameStaysAnimated(Integer duration, int stored) throws IOException {
        var sheet = sheet(1, "{}", "........", "........");
        service.addTiles(1L, "alex", png, List.of(animation(duration, frame(1)), animation(duration)));
        assertPixels(sheet, "GGWW....", "GGWW....");
        assertTileMap(sheet, ("{'0,0':{'sourceRef':'upload/t/0','animated':true,'frameCount':1,'frameDuration':%d,'frameSlots':[{'col':0,'row':0}]},"
                + "'1,0':{'sourceRef':'upload/t/0','animated':true,'frameCount':1,'frameDuration':%d,'frameSlots':[{'col':1,'row':0}]}}")
                .formatted(stored, stored));
    }

    @Test
    void addingUsesTheHeightAndWidthOfTheStoredImage() throws IOException {
        var sheet = sheet(1, "{}", "WWWWWWWWWW", "WWWWWWWWWW", "WWWWWWWWWW", "WWWWWWWWWW", "WWWWWWWWWW");
        sheet.setComposedHeight(2);
        service.addTiles(1L, "alex", png, List.of(tile(0)));
        assertPixels(sheet, "RRWWWWWWWW", "RRWWWWWWWW", "WWWWWWWWWW", "WWWWWWWWWW", "WWWWWWWWWW");
        assertSize(sheet, 5, 2);

        service.addTiles(1L, "alex", png, java.util.Collections.nCopies(8, tile(0)));
        assertPixels(sheet, "RRRRRRRRWW", "RRRRRRRRWW", "RRRRRRRRWW", "RRRRRRRRWW", "RRWWWWWWWW", "RR........");
        assertSize(sheet, 6, 3);
    }

    @Test
    void tilesRememberTheirSettingsAndTheirSource() throws IOException {
        var sheet = sheet(1, "{}", "........", "........");
        when(sourceImages.readImage(7L, 5L)).thenReturn(image("RGBW", "WBGR"));
        var region = new TileRegionRequest("t", 0, 0, 2, 2, List.of("#fff"), List.of("0,1"), false, null, null, new SourceRegion(5L, 2, 0));
        service.addTiles(1L, "alex", null, List.of(region, region));
        assertPixels(sheet, "BWBW....", "GRGR....");
        String slot = "'animated':false,'blockedColors':['#fff'],'deletedPixels':['0,1'],"
                + "'source':{'imageId':5,'x':2,'y':0,'width':2,'height':2}}";
        assertTileMap(sheet, "{'0,0':{'sourceRef':'upload/t/0'," + slot + ",'1,0':{'sourceRef':'upload/t/0'," + slot + "}");
        verify(sourceImages).readImage(7L, 5L);
    }

    @Test
    void aFailingRegionDiscardsTheWholeEdit() throws IOException {
        var sheet = sheet(1, "{'0,0':{}}", "WW......", "WW......");
        when(sourceImages.readImage(7L, 5L)).thenReturn(image("RG"));
        var outside = new TileRegionRequest("t", 0, 0, 1, 1, null, null, false, null, null, new SourceRegion(5L, 2, 0));
        String url = sheet.getImageUrl();
        assertThatIllegalArgumentException().isThrownBy(() -> service.addTiles(1L, "alex", png, List.of(tile(0), outside)))
                .withMessage("The tile must be inside of the source image.");
        assertThatIllegalArgumentException().isThrownBy(() -> service.restitchTile(1L, 0, 0, "alex", png, outside));
        assertThatIllegalArgumentException().isThrownBy(() -> service.restitchTile(1L, 0, 0, "alex", null, tile(0)))
                .withMessage("A source image is required.");

        assertThat(sheet.getImageUrl()).isEqualTo(url);
        assertPixels(sheet, "WW......", "WW......");
        assertTileMap(sheet, "{'0,0':{}}");
        assertThat(files()).containsExactly(file(sheet));
    }

    @Test
    void anInvalidUploadIsReportedBeforeAnUnreadableSheet() throws IOException {
        Files.delete(file(sheet(1, "{}", "........", "........")));
        var invalid = new MockMultipartFile("source", new byte[] {1});
        assertThatIllegalArgumentException().isThrownBy(() -> service.addTiles(1L, "alex", invalid, List.of(tile(0))));
        assertThatIllegalArgumentException().isThrownBy(() -> service.restitchTile(1L, 0, 0, "alex", invalid, tile(0)));
        assertThatThrownBy(() -> service.addTiles(1L, "alex", png, List.of(tile(0)))).isInstanceOf(ResponseStatusException.class);
        assertThat(service.addTiles(1L, "alex", invalid, List.of()).addedTiles()).isEmpty();
        assertThat(service.addTiles(1L, "alex", invalid, null).addedTiles()).isEmpty();
    }

    @Test
    void restitchingAnAnimationReplacesItsFrames() throws IOException {
        var sheet = sheet(1, "{" + ANIMATION + ",'1,0':{'keep':true}}", "RRGGBB..", "RRGGBB..");
        service.restitchTile(1L, 0, 0, "alex", png, animation(null, frame(3), frame(2), frame(1), frame(0)));

        assertPixels(sheet, "WWGGBBGG", "WWGGBBGG", "RR......", "RR......");
        assertSize(sheet, 4, 2);
        assertTileMap(sheet, "{'1,0':{'keep':true},'0,0':{'sourceRef':'restitch/t/0','animated':true,'frameCount':4,'frameDuration':120,"
                + "'frameSlots':[{'col':0,'row':0},{'col':2,'row':0},{'col':3,'row':0},{'col':0,'row':1}]},"
                + "'2,0':{'sourceRef':'restitch/t/1','animated':false},'3,0':{'sourceRef':'restitch/t/2','animated':false},"
                + "'0,1':{'sourceRef':'restitch/t/3','animated':false}}");
        assertThat(sheet.getTileMap().keySet()).containsExactly("1,0", "0,0", "2,0", "3,0", "0,1");
    }

    /** Different from added tiles: the region of the tile counts, not the one of its only frame. */
    @Test
    void restitchingToOneFrameEndsTheAnimation() throws IOException {
        var sheet = sheet(1, "{" + ANIMATION + "}", "RR..BB..", "RR..BB..");
        service.restitchTile(1L, 0, 0, "alex", png, animation(50, frame(1)));
        assertPixels(sheet, "WW......", "WW......");
        assertTileMap(sheet, "{'0,0':{'sourceRef':'restitch/t/0','animated':false}}");
    }

    private static final String REUSED_FRAME = ANIMATION.replace("upload/x/1", "upload/other/0");
    private static final String OTHER_TILE = "'2,0':{'sourceRef':'upload/other/0','animated':false}";

    @Test
    void restitchingKeepsATileThatReusesAFrameSlot() throws IOException {
        var sheet = sheet(1, "{" + REUSED_FRAME + "}", "RR..BB..", "RR..BB..");
        service.restitchTile(1L, 0, 0, "alex", png, animation(null, frame(1), frame(3)));
        assertPixels(sheet, "GGWWBB..", "GGWWBB..");
        assertTileMap(sheet, "{" + OTHER_TILE + ",'0,0':{'sourceRef':'restitch/t/0','animated':true,'frameCount':2,'frameDuration':120,"
                + "'frameSlots':[{'col':0,'row':0},{'col':1,'row':0}]},'1,0':{'sourceRef':'restitch/t/1','animated':false}}");
    }

    @Test
    void movingKeepsATileThatReusesAFrameSlot() throws IOException {
        var source = sheet(1, "{" + REUSED_FRAME + "}", "RR..BB..", "RR..BB..");
        var target = sheet(2, "{}", "........", "........");
        service.moveTileToTilesetGroup(1L, "a", 0, 0, "alex", new MoveTileRequest(2L, "a", false));
        assertPixels(source, "....BB..", "....BB..");
        assertTileMap(source, "{" + OTHER_TILE + "}");
        assertPixels(target, "RR......", "RR......");
        assertTileMap(target, "{'0,0':{'sourceRef':'moved/1/0,0/0','animated':true,'frameCount':1,'frameDuration':90,"
                + "'frameSlots':[{'col':0,'row':0}]}}");
    }

    @Test
    void duplicatingDoesNotCopyATileThatReusesAFrameSlot() throws IOException {
        var sheet = sheet(1, "{" + REUSED_FRAME + "}", "RR..BB..", "RR..BB..");
        service.moveTileToTilesetGroup(1L, "a", 0, 0, "alex", new MoveTileRequest(1L, "a", true));
        assertPixels(sheet, "RRRRBB..", "RRRRBB..");
        assertTileMap(sheet, "{" + REUSED_FRAME + ",'1,0':{'sourceRef':'moved/1/0,0/0','animated':true,'frameCount':1,'frameDuration':90,"
                + "'frameSlots':[{'col':1,'row':0}]}}");
    }

    @Test
    void restitchingAnEmptySlotCreatesATile() throws IOException {
        var sheet = sheet(1, "{}", "WWWWWWWW", "WWWWWWWW");
        sheet.setComposedHeight(12);
        service.restitchTile(1L, 1, 2, "alex", png, tile(0));
        assertPixels(sheet, "WWWWWWWW", "WWWWWWWW", "........", "........", "..RR....", "..RR....");
        assertSize(sheet, 12, 3);
        assertThat(sheet.getTileMap()).containsOnlyKeys("1,2");
    }

    @ParameterizedTest
    @CsvSource({"-1,0", "0,-1", "4,0", "4,1", "0,512", "0,2147483647"})
    void restitchingOutsideOfTheSheetChangesNothing(int col, int row) throws IOException {
        var sheet = sheet(1, "{'0,0':{}}", "WW......", "WW......");
        String url = sheet.getImageUrl();
        assertThatIllegalArgumentException().isThrownBy(() -> service.restitchTile(1L, col, row, "alex", png, tile(0)))
                .withMessage("The tile position must be inside of the tileset.");

        assertThat(sheet.getImageUrl()).isEqualTo(url);
        assertPixels(sheet, "WW......", "WW......");
        assertSize(sheet, 2, 1);
        assertTileMap(sheet, "{'0,0':{}}");
        assertThat(files()).containsExactly(file(sheet));
    }

    @Test
    void restitchingWorksInTheLastValidSlot() throws IOException {
        var sheet = sheet(1, "{}", "........", "........");
        service.restitchTile(1L, 3, 511, "alex", png, tile(0));
        assertSize(sheet, 1024, 512);
        assertThat(sheet.getTileMap()).containsOnlyKeys("3,511");
    }

    /** Images that were imported as a whole can be wider than the sheet, and keep their width when it grows. */
    @Test
    void restitchingReachesAllColumnsOfAWiderImage() throws IOException {
        var sheet = sheet(1, "{}", "WWWWWWWWWW", "WWWWWWWWWW");
        service.restitchTile(1L, 4, 0, "alex", png, tile(0));
        assertPixels(sheet, "WWWWWWWWRR", "WWWWWWWWRR");
        service.restitchTile(1L, 4, 1, "alex", png, tile(0));
        assertPixels(sheet, "WWWWWWWWRR", "WWWWWWWWRR", "........RR", "........RR");
        assertThatIllegalArgumentException().isThrownBy(() -> service.restitchTile(1L, 5, 0, "alex", png, tile(0)));
    }

    /** Adding tiles has no limit, so a sheet can have more rows. */
    @Test
    void restitchingReachesAllRowsOfATallerSheet() throws IOException {
        String[] rows = new String[1200];
        Arrays.fill(rows, "........");
        var sheet = sheet(1, "{}", rows);
        service.restitchTile(1L, 0, 599, "alex", png, tile(0));
        assertThat(sheet.getTileMap()).containsOnlyKeys("0,599");
        assertThatIllegalArgumentException().isThrownBy(() -> service.restitchTile(1L, 0, 600, "alex", png, tile(0)));
    }

    @Test
    void removingClearsPixelsButKeepsTheSize() throws IOException {
        var sheet = sheet(1, "{" + ANIMATION + ",'1,0':{}}", "RRGGBB..", "RRGGBB..", "WWWWWWWW");
        sheet.setRows(9);
        service.removeTile(1L, 0, 0, "alex");
        assertPixels(sheet, "..GG....", "..GG....", "WWWWWWWW");
        assertSize(sheet, 3, 9);
        assertTileMap(sheet, "{'1,0':{}}");

        service.removeTile(1L, 3, 0, "alex");
        assertTileMap(sheet, "{'1,0':{}}");
    }

    @Test
    void movingScalesTheTileAndCopiesTheSettingsOfItsFrames() throws IOException {
        var source = sheet(1, "{" + ANIMATION.replace("'animated':false", "'animated':false,'other':1,'deletedPixels':['0,0'],'source':{'imageId':5}")
                + "}", "RG..BW..", "WB..GR..");
        var target = sheet(2, "{'0,0':{}}", "WWWWWWWW");
        target.setTileWidth(4);
        target.setTileHeight(1);
        service.moveTileToTilesetGroup(1L, "a", 0, 0, "alex", new MoveTileRequest(2L, "a", false));

        assertPixels(target, "WWWWRRGG", "BBWW....");
        assertThat(List.of(target.getComposedHeight(), target.getRows())).containsExactly(2, 2);
        assertTileMap(target, "{'0,0':{},'1,0':{'sourceRef':'moved/1/0,0/0','animated':true,'frameCount':2,'frameDuration':90,"
                + "'frameSlots':[{'col':1,'row':0},{'col':0,'row':1}]},"
                + "'0,1':{'animated':false,'deletedPixels':['0,0'],'source':{'imageId':5},'sourceRef':'moved/1/0,0/1'}}");
        assertThat(target.getEditorGroups()).containsExactly(Map.of("id", "a", "tiles", List.of("0,0", "1,0")));
        assertPixels(source, "........", "........");
        assertTileMap(source, "{}");
        assertThat(source.getEditorGroups()).containsExactly(Map.of("id", "a", "tiles", List.of()));
        assertThat(files()).containsExactlyInAnyOrder(file(source), file(target));
    }

    @Test
    void duplicatingInTheSameTilesetKeepsTheOriginal() throws IOException {
        var sheet = sheet(1, "{" + ANIMATION + "}", "RR..BB..", "RR..BB..");
        service.moveTileToTilesetGroup(1L, "a", 0, 0, "alex", new MoveTileRequest(1L, "a", true));
        assertPixels(sheet, "RRRRBBBB", "RRRRBBBB");
        assertTileMap(sheet, "{" + ANIMATION + ",'1,0':{'sourceRef':'moved/1/0,0/0','animated':true,'frameCount':2,'frameDuration':90,"
                + "'frameSlots':[{'col':1,'row':0},{'col':3,'row':0}]},'3,0':{'animated':false,'sourceRef':'moved/1/0,0/1'}}");
    }

    /** The files of rolled back edits stay behind, see the known gaps in docs/architecture.md. */
    @Test
    void usedStatesStopARemovalBeforeAndAMoveAfterTheFirstFile() throws IOException {
        var source = sheet(1, "{'0,0':{}}", "RR......", "RR......");
        sheet(2, "{}", "........", "........");
        doThrow(new IllegalStateException()).when(usage).requireNoRemovedTileStateInUse(eq(source), any());
        assertThatThrownBy(() -> service.removeTile(1L, 0, 0, "alex")).isInstanceOf(IllegalStateException.class);
        verify(storage, times(0)).writeImage(any(), any(), any());

        assertThatThrownBy(() -> service.moveTileToTilesetGroup(1L, "a", 0, 0, "alex", new MoveTileRequest(2L, "a", false)))
                .isInstanceOf(IllegalStateException.class);
        verify(storage, times(2)).writeImage(any(), any(), any());
    }

    @Test
    void everyEditSavesTheNewFileAndDeletesTheOldOneAfterTheCommit() throws IOException {
        var sheet = sheet(1, "{'0,0':{}}", "RR......", "RR......");
        List<Runnable> edits = List.of(
                () -> service.addTiles(1L, "alex", png, List.of(tile(0))),
                () -> service.restitchTile(1L, 0, 0, "alex", png, tile(0)),
                () -> service.removeTile(1L, 0, 0, "alex"));
        for (Runnable edit : edits) {
            Path before = file(sheet);
            clearInvocations(storage, repository);
            TransactionSynchronizationManager.initSynchronization();
            try {
                edit.run();
                var order = inOrder(storage, repository);
                order.verify(storage).read(any());
                order.verify(storage).writeImage(eq(7L), any(), any());
                order.verify(repository).save(sheet);
                order.verify(repository).existsByImageUrl(any());
                order.verify(repository).save(sheet);
                assertThat(files()).containsExactlyInAnyOrder(before, file(sheet));
                TransactionSynchronizationManager.getSynchronizations().forEach(action -> action.afterCommit());
            } finally {
                TransactionSynchronizationManager.clearSynchronization();
            }
            assertThat(files()).containsExactly(file(sheet));
        }
    }
}
