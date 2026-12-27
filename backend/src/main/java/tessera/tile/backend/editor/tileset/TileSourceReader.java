package tessera.tile.backend.editor.tileset;

import java.awt.image.BufferedImage;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.web.multipart.MultipartFile;
import tessera.tile.backend.editor.PngReader;
import tessera.tile.backend.editor.SourceImageService;
import tessera.tile.backend.editor.tileset.TilesetDtos.SourceRegion;
import tessera.tile.backend.editor.tileset.TilesetDtos.TileFrameRequest;

/**
 * Finds the pixels of tiles. They come from a stored source image, or from the uploaded image if their original is
 * unknown. The slot of a tile with a known source remembers the region, so that it can be moved later.
 */
public final class TileSourceReader {

    /** Key of the region in the slot of a tile. */
    private static final String KEY = "source";

    public record Region(BufferedImage image, int x, int y) {
    }

    private final SourceImageService sourceImages;
    private final Long projectId;
    private final BufferedImage uploaded;
    private final Map<Long, BufferedImage> stored = new HashMap<>();

    TileSourceReader(SourceImageService sourceImages, Long projectId, MultipartFile upload) {
        this.sourceImages = sourceImages;
        this.projectId = projectId;
        this.uploaded = upload == null ? null : PngReader.read(upload);
    }

    Region region(TileFrameRequest frame) {
        SourceRegion source = frame.source();
        if (source == null) {
            if (uploaded == null) throw new IllegalArgumentException("A source image is required.");
            return new Region(uploaded, frame.sourceX(), frame.sourceY());
        }
        BufferedImage image = stored.computeIfAbsent(source.imageId(), id -> sourceImages.readImage(projectId, id));
        requireInside(source.x(), frame.width(), image.getWidth());
        requireInside(source.y(), frame.height(), image.getHeight());
        return new Region(image, source.x(), source.y());
    }

    /** An image that is smaller than the tile is used from its corner. */
    private static void requireInside(int start, int size, int imageSize) {
        if (start < 0 || start > Math.max(0, imageSize - size)) {
            throw new IllegalArgumentException("The tile must be inside of the source image.");
        }
    }

    static void write(Map<String, Object> slot, TileFrameRequest frame) {
        SourceRegion source = frame.source();
        if (source == null) return;
        Map<String, Object> region = new LinkedHashMap<>();
        region.put("imageId", source.imageId());
        region.put("x", source.x());
        region.put("y", source.y());
        region.put("width", frame.width());
        region.put("height", frame.height());
        slot.put(KEY, region);
    }

    static void copy(Object sourceSlot, Map<String, Object> targetSlot) {
        if (sourceSlot instanceof Map<?, ?> slot && slot.get(KEY) != null) targetSlot.put(KEY, slot.get(KEY));
    }
}
