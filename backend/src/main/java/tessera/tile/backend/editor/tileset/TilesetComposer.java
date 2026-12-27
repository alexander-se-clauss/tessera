package tessera.tile.backend.editor.tileset;

import static tessera.tile.backend.editor.tileset.ComposedTilesetSlots.ownedSlots;
import static tessera.tile.backend.editor.tileset.ComposedTilesetSlots.reserveSlots;

import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import tessera.tile.backend.editor.tileset.TilesetDtos.AddedTileResponse;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileFrameRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileRegionRequest;

/**
 * Edits the tiles of a composed tileset in memory: allocates the slots of all frames, copies the pixels and describes
 * the slots in the tile map. Loading and storing the sheets is up to the caller.
 *
 * <p>Every edit returns the changed sheet. It draws into the given image, so the given sheet must not be used
 * afterwards, also when the edit fails. The given tile map stays as it is.
 */
public final class TilesetComposer {
    private static final int DEFAULT_FRAME_DURATION = 120;
    /** The same limit as for the rows in {@code TilesetRequest}. */
    private static final int MAX_NEW_ROWS = 512;

    /** The added tiles are in the order of the regions, and their slots in the order of the frames. */
    public record AddedTiles(ComposedSheet sheet, List<AddedTileResponse> tiles) {
    }

    /** The slot is the one of the first frame. */
    public record CopiedTile(ComposedSheet sheet, String slot) {
    }

    public record RemovedTile(ComposedSheet sheet, List<String> freedSlots) {
    }

    private TilesetComposer() {
    }

    /** Puts each region, with all its frames, into the first free slots. */
    public static AddedTiles addTiles(
            ComposedSheet sheet, List<TileRegionRequest> regions, Function<TileFrameRequest, TileSourceReader.Region> source) {
        ComposedSheet next = withOwnTileMap(sheet);
        List<AddedTileResponse> added = new ArrayList<>();
        for (TileRegionRequest region : regions) {
            boolean animated = Boolean.TRUE.equals(region.animated());
            List<TileFrameRequest> frames = hasFrames(region) ? region.frames() : List.of(singleFrame(region));
            List<int[]> slots = reserveSlots(next.tileMap(), next.columns(), frames.size());
            next = growFor(next, slots);
            drawFrames(next, slots, frames, source, region, animated, "upload/");
            int[] first = slots.getFirst();
            added.add(new AddedTileResponse(region.clientId(), first[0], first[1], positions(slots)));
        }
        return new AddedTiles(next, added);
    }

    /** Cuts a tile again. It keeps its slot, and its further frames get new ones. */
    public static ComposedSheet restitchTile(
            ComposedSheet sheet, int col, int row, TileRegionRequest region,
            Function<TileFrameRequest, TileSourceReader.Region> source) {
        requireInside(col >= 0 && row >= 0 && row < Math.max(MAX_NEW_ROWS, sheet.rows()));
        ComposedSheet next = withOwnTileMap(sheet);
        Map<String, Object> tileMap = next.tileMap();
        for (int[] oldSlot : ownedSlots(tileMap, col, row, next.columns())) {
            tileMap.remove(key(oldSlot));
            clearSlot(next, oldSlot);
        }

        boolean animated = hasFrames(region) && region.frames().size() > 1;
        List<TileFrameRequest> frames = animated ? region.frames() : List.of(singleFrame(region));
        List<int[]> slots = new ArrayList<>();
        slots.add(new int[] { col, row });
        if (animated) {
            tileMap.put(key(col, row), Map.of("reserved", true));
            slots.addAll(reserveSlots(tileMap, next.columns(), frames.size() - 1));
            tileMap.remove(key(col, row));
        }
        next = growFor(next, slots);
        // An imported image can have more columns than the sheet.
        requireInside(col < next.image().getWidth() / next.tileWidth());
        drawFrames(next, slots, frames, source, region, animated, "restitch/");
        return next;
    }

    private static void requireInside(boolean inside) {
        if (!inside) throw new IllegalArgumentException("The tile position must be inside of the tileset.");
    }

    /** Clears a tile with all its animation frames. */
    public static RemovedTile removeTile(ComposedSheet sheet, int col, int row) {
        ComposedSheet next = withOwnTileMap(sheet);
        List<String> freed = new ArrayList<>();
        for (int[] slot : ownedSlots(next.tileMap(), col, row, next.columns())) {
            clearSlot(next, slot);
            freed.add(key(slot));
        }
        freed.forEach(next.tileMap()::remove);
        return new RemovedTile(next, freed);
    }

    /** Copies a tile with all its frames into the first free slots of the target. The source stays as it is. */
    public static CopiedTile copyTile(ComposedSheet source, Long sourceTilesetId, int col, int row, ComposedSheet target) {
        Map<String, Object> tileData = slotData(source.tileMap(), key(col, row));
        List<int[]> sourceSlots = ownedSlots(source.tileMap(), col, row, source.columns());
        ComposedSheet next = withOwnTileMap(target);
        List<int[]> targetSlots = reserveSlots(next.tileMap(), next.columns(), sourceSlots.size());
        next = growFor(next, targetSlots);

        for (int frame = 0; frame < sourceSlots.size(); frame += 1) {
            int[] from = sourceSlots.get(frame);
            var region = new TileSourceReader.Region(
                    source.image(), from[0] * source.tileWidth(), from[1] * source.tileHeight());
            drawTile(next, targetSlots.get(frame), region, source.tileWidth(), source.tileHeight());
            Map<String, Object> data = tileData;
            if (frame > 0) {
                data = new LinkedHashMap<>(Map.of("animated", false));
                Object frameData = source.tileMap().get(key(from));
                TilePixelSettings.copy(frameData, data);
                TileSourceReader.copy(frameData, data);
            }
            data.put("sourceRef", "moved/" + sourceTilesetId + "/" + key(col, row) + "/" + frame);
            next.tileMap().put(key(targetSlots.get(frame)), data);
        }
        // The record of the source can name slots that are not its own anymore.
        if (tileData.containsKey("frameCount") || tileData.containsKey("frameSlots")) {
            tileData.put("frameCount", targetSlots.size());
            tileData.put("frameSlots", positions(targetSlots));
        }
        return new CopiedTile(next, key(targetSlots.getFirst()));
    }

    private static boolean hasFrames(TileRegionRequest region) {
        return Boolean.TRUE.equals(region.animated()) && region.frames() != null && !region.frames().isEmpty();
    }

    private static TileFrameRequest singleFrame(TileRegionRequest region) {
        return new TileFrameRequest(region.sourceX(), region.sourceY(), region.width(), region.height(),
                region.blockedColors(), region.deletedPixels(), region.source());
    }

    /** The first slot describes the animation, and every slot the settings and the source of its own frame. */
    private static void drawFrames(
            ComposedSheet sheet, List<int[]> slots, List<TileFrameRequest> frames,
            Function<TileFrameRequest, TileSourceReader.Region> source,
            TileRegionRequest region, boolean animated, String refPrefix) {
        for (int i = 0; i < frames.size(); i += 1) {
            TileFrameRequest frame = frames.get(i);
            drawTile(sheet, slots.get(i), source.apply(frame), frame.width(), frame.height());
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("sourceRef", refPrefix + region.clientId() + "/" + i);
            data.put("animated", animated && i == 0);
            if (animated && i == 0) {
                data.put("frameCount", frames.size());
                data.put("frameDuration", region.frameDuration() != null && region.frameDuration() > 0
                        ? region.frameDuration() : DEFAULT_FRAME_DURATION);
                data.put("frameSlots", positions(slots));
            }
            TilePixelSettings.write(data, frame.blockedColors(), frame.deletedPixels());
            TileSourceReader.write(data, frame);
            sheet.tileMap().put(key(slots.get(i)), data);
        }
    }

    private static ComposedSheet withOwnTileMap(ComposedSheet sheet) {
        return new ComposedSheet(
                sheet.image(), new LinkedHashMap<>(sheet.tileMap()), sheet.width(), sheet.tileWidth(), sheet.tileHeight());
    }

    /** Makes room for the slots. The image never gets narrower, because an imported one can be wider than the sheet. */
    private static ComposedSheet growFor(ComposedSheet sheet, List<int[]> slots) {
        int height = slots.stream().mapToInt(slot -> slot[1] + 1).max().orElseThrow() * sheet.tileHeight();
        if (height <= sheet.height()) return sheet;
        int width = Math.max(sheet.width(), sheet.image().getWidth());
        BufferedImage grown = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = grown.createGraphics();
        graphics.drawImage(sheet.image(), 0, 0, null);
        graphics.dispose();
        return new ComposedSheet(grown, sheet.tileMap(), sheet.width(), sheet.tileWidth(), sheet.tileHeight());
    }

    /**
     * Scales the region to the size of the slot. Pixels outside of the source stay transparent. The image keeps all
     * other pixels, because {@link TilePixelSettings} are only applied when a tile is drawn.
     */
    private static void drawTile(ComposedSheet sheet, int[] slot, TileSourceReader.Region from, int sourceW, int sourceH) {
        int targetX = slot[0] * sheet.tileWidth();
        int targetY = slot[1] * sheet.tileHeight();
        BufferedImage source = from.image();
        for (int y = 0; y < sheet.tileHeight(); y += 1) {
            for (int x = 0; x < sheet.tileWidth(); x += 1) {
                int sx = from.x() + Math.min(sourceW - 1, (x * sourceW) / sheet.tileWidth());
                int sy = from.y() + Math.min(sourceH - 1, (y * sourceH) / sheet.tileHeight());
                boolean inside = sx >= 0 && sx < source.getWidth() && sy >= 0 && sy < source.getHeight();
                sheet.image().setRGB(targetX + x, targetY + y, inside ? source.getRGB(sx, sy) : 0);
            }
        }
    }

    private static void clearSlot(ComposedSheet sheet, int[] slot) {
        int startX = slot[0] * sheet.tileWidth();
        int startY = slot[1] * sheet.tileHeight();
        for (int y = startY; y < startY + sheet.tileHeight() && y < sheet.image().getHeight(); y += 1) {
            for (int x = startX; x < startX + sheet.tileWidth() && x < sheet.image().getWidth(); x += 1) {
                sheet.image().setRGB(x, y, 0);
            }
        }
    }

    /** A copy of what the tile map knows about the slot. */
    private static Map<String, Object> slotData(Map<String, Object> tileMap, String slot) {
        Map<String, Object> data = new LinkedHashMap<>();
        if (tileMap.get(slot) instanceof Map<?, ?> stored) {
            stored.forEach((key, value) -> data.put(String.valueOf(key), value));
        }
        return data;
    }

    private static List<Map<String, Integer>> positions(List<int[]> slots) {
        return slots.stream().map(slot -> Map.of("col", slot[0], "row", slot[1])).toList();
    }

    private static String key(int[] slot) {
        return key(slot[0], slot[1]);
    }

    private static String key(int col, int row) {
        return col + "," + row;
    }
}
