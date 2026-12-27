package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.awt.image.BufferedImage;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import tessera.tile.backend.editor.tileset.ComposedSheet;
import tessera.tile.backend.editor.tileset.TileSourceReader;
import tessera.tile.backend.editor.tileset.TilesetComposer;
import tessera.tile.backend.editor.tileset.TilesetDtos.AddedTileResponse;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileFrameRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileRegionRequest;

/** Without files and database. {@link TilesetImageEditTest} covers what a tileset stores after each edit. */
class TilesetComposerTest {
    private static final int RED = 0xffff0000;
    private static final int GREEN = 0xff00ff00;
    private static final int BLUE = 0xff0000ff;
    private static final BufferedImage SOURCE = pixels(3, RED, GREEN, BLUE);

    /** Row by row. */
    private static BufferedImage pixels(int width, int... colors) {
        var image = new BufferedImage(width, colors.length / width, BufferedImage.TYPE_INT_ARGB);
        for (int i = 0; i < colors.length; i += 1) image.setRGB(i % width, i / width, colors[i]);
        return image;
    }

    /** Three columns of tiles with one pixel. The tile map is immutable, so an edit cannot change it. */
    private static ComposedSheet sheet(Map<String, Object> tileMap, int... colors) {
        return new ComposedSheet(pixels(3, colors), tileMap, 3, 1, 1);
    }

    private static List<Integer> colors(ComposedSheet sheet) {
        var image = sheet.image();
        return IntStream.range(0, image.getWidth() * image.getHeight())
                .mapToObj(i -> image.getRGB(i % image.getWidth(), i / image.getWidth())).toList();
    }

    private static TileFrameRequest frame(int x) {
        return new TileFrameRequest(x, 0, 1, 1, null, null, null);
    }

    private static TileRegionRequest tile(int x) {
        return new TileRegionRequest("t", x, 0, 1, 1, null, null, false, null, null, null);
    }

    private static TileRegionRequest animation(TileFrameRequest... frames) {
        return new TileRegionRequest("a", 0, 0, 1, 1, null, null, true, 80, List.of(frames), null);
    }

    private static TileSourceReader.Region source(TileFrameRequest frame) {
        return new TileSourceReader.Region(SOURCE, frame.sourceX(), frame.sourceY());
    }

    private static Map<String, Integer> slot(int col, int row) {
        return Map.of("col", col, "row", row);
    }

    /** An animation in the slots 0,0 and 2,0. */
    private static Map<String, Object> animationSlots(String secondFrame) {
        return Map.of("0,0", Map.of("sourceRef", "upload/a/0", "animated", true, "frameCount", 2,
                        "frameSlots", List.of(slot(0, 0), slot(2, 0))),
                "2,0", Map.of("sourceRef", secondFrame, "animated", false));
    }

    @Test
    void sizesNeverDropBelowOneTile() {
        var sheet = new ComposedSheet(new BufferedImage(5, 7, BufferedImage.TYPE_INT_ARGB), Map.of(), 256, 16, 3);
        assertThat(List.of(sheet.columns(), sheet.height(), sheet.rows())).containsExactly(16, 7, 2);
        var small = new ComposedSheet(sheet.image(), Map.of(), 8, 16, 16);
        assertThat(List.of(small.columns(), small.rows())).containsExactly(1, 1);
    }

    @Test
    void addsFramesInOrderToTheFreeSlots() {
        var added = TilesetComposer.addTiles(sheet(Map.of("1,0", Map.of()), 0, RED, 0),
                List.of(animation(frame(2), frame(1), frame(0)), tile(1)), TilesetComposerTest::source);

        assertThat(colors(added.sheet())).containsExactly(BLUE, RED, GREEN, RED, GREEN, 0);
        assertThat(added.sheet().rows()).isEqualTo(2);
        assertThat(added.sheet().tileMap().keySet()).containsExactly("1,0", "0,0", "2,0", "0,1", "1,1");
        assertThat(added.tiles()).containsExactly(
                new AddedTileResponse("a", 0, 0, List.of(slot(0, 0), slot(2, 0), slot(0, 1))),
                new AddedTileResponse("t", 1, 1, List.of(slot(1, 1))));
    }

    /** Like an image that was imported as a whole: five columns, but new tiles only use the first three. */
    @Test
    void growingKeepsTheColumnsOfAWiderImage() {
        Map<String, Object> tileMap = Map.of("0,0", Map.of(), "1,0", Map.of(), "2,0", Map.of(), "4,0", Map.of());
        var added = TilesetComposer.addTiles(new ComposedSheet(pixels(5, RED, RED, RED, GREEN, BLUE), tileMap, 3, 1, 1),
                List.of(tile(1)), TilesetComposerTest::source);

        assertThat(colors(added.sheet())).containsExactly(RED, RED, RED, GREEN, BLUE, GREEN, 0, 0, 0, 0);
        assertThat(added.sheet().tileMap()).containsAllEntriesOf(tileMap).containsKey("0,1").hasSize(5);

        var again = TilesetComposer.restitchTile(added.sheet(), 4, 2, tile(0), TilesetComposerTest::source);
        assertThat(colors(again)).startsWith(RED, RED, RED, GREEN, BLUE, GREEN).endsWith(RED).hasSize(15);
    }

    @Test
    void growingWidensANarrowImage() {
        var narrow = new ComposedSheet(pixels(1, RED), Map.of("0,0", Map.of(), "1,0", Map.of(), "2,0", Map.of()), 3, 1, 1);
        var added = TilesetComposer.addTiles(narrow, List.of(tile(1)), TilesetComposerTest::source);
        assertThat(colors(added.sheet())).containsExactly(RED, 0, 0, GREEN, 0, 0);
    }

    @Test
    void restitchingKeepsTheSlotOfTheTile() {
        var next = TilesetComposer.restitchTile(sheet(animationSlots("upload/a/1"), RED, 0, RED),
                0, 0, animation(frame(1), frame(2)), TilesetComposerTest::source);
        assertThat(colors(next)).containsExactly(GREEN, BLUE, 0);
        assertThat(next.tileMap()).containsOnlyKeys("0,0", "1,0");
        assertThat(next.tileMap().get("0,0")).isEqualTo(Map.of("sourceRef", "restitch/a/0", "animated", true,
                "frameCount", 2, "frameDuration", 80, "frameSlots", List.of(slot(0, 0), slot(1, 0))));
    }

    @Test
    void removingReturnsTheFreedSlots() {
        var removed = TilesetComposer.removeTile(sheet(animationSlots("upload/a/1"), RED, GREEN, BLUE), 0, 0);
        assertThat(removed.freedSlots()).containsExactly("0,0", "2,0");
        assertThat(removed.sheet().tileMap()).isEmpty();
        assertThat(colors(removed.sheet())).containsExactly(0, GREEN, 0);

        var reused = TilesetComposer.removeTile(sheet(animationSlots("upload/b/0"), RED, GREEN, BLUE), 0, 0);
        assertThat(reused.freedSlots()).containsExactly("0,0");
        assertThat(reused.sheet().tileMap()).containsOnlyKeys("2,0");
        assertThat(colors(reused.sheet())).containsExactly(0, GREEN, BLUE);
    }

    @Test
    void copyingLeavesTheSourceAlone() {
        var source = sheet(animationSlots("upload/a/1"), RED, 0, BLUE);
        var copied = TilesetComposer.copyTile(source, 9L, 0, 0, sheet(Map.of("0,0", Map.of(), "1,0", Map.of()), GREEN, GREEN, 0));

        assertThat(copied.slot()).isEqualTo("2,0");
        assertThat(colors(copied.sheet())).containsExactly(GREEN, GREEN, RED, BLUE, 0, 0);
        assertThat(copied.sheet().tileMap()).containsOnlyKeys("0,0", "1,0", "2,0", "0,1")
                .containsEntry("2,0", Map.of("sourceRef", "moved/9/0,0/0", "animated", true, "frameCount", 2,
                        "frameSlots", List.of(slot(2, 0), slot(0, 1))))
                .containsEntry("0,1", Map.of("sourceRef", "moved/9/0,0/1", "animated", false));
        assertThat(source.tileMap()).isEqualTo(animationSlots("upload/a/1"));
        assertThat(colors(source)).containsExactly(RED, 0, BLUE);
    }

    @Test
    void passesOnTheErrorOfAnUnreadableSource() {
        var unreadable = new IllegalArgumentException();
        assertThatThrownBy(() -> TilesetComposer.addTiles(sheet(Map.of(), 0, 0, 0), List.of(tile(0)), frame -> {
            throw unreadable;
        })).isSameAs(unreadable);
    }
}
