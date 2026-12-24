package tessera.tile.backend.editor.tileset;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import tessera.tile.backend.editor.model.AssetType;

/** Requests and responses that only the tileset endpoints use. The asset import returns tilesets too, so their response is shared. */
public final class TilesetDtos {

    private TilesetDtos() {
    }

    public record TilesetRequest(
            @NotBlank(message = "Tileset name is required.")
            @Size(max = 120, message = "Tileset name must be at most 120 characters.")
            String name,
            @Size(max = 10_000_000, message = "Tileset imageUrl is too large.")
            String imageUrl,
            AssetType assetType,
            String type,
            @Min(value = 1, message = "Tileset tileWidth must be at least 1.")
            @Max(value = 256, message = "Tileset tileWidth must be at most 256.")
            Integer tileWidth,
            @Min(value = 1, message = "Tileset tileHeight must be at least 1.")
            @Max(value = 256, message = "Tileset tileHeight must be at most 256.")
            Integer tileHeight,
            @Min(value = 1, message = "Tileset columns must be at least 1.")
            @Max(value = 512, message = "Tileset columns must be at most 512.")
            Integer columns,
            @Min(value = 1, message = "Tileset rows must be at least 1.")
            @Max(value = 512, message = "Tileset rows must be at most 512.")
            Integer rows,
            @Min(value = 0, message = "Tileset margin must be at least 0.")
            Integer margin,
            @Min(value = 0, message = "Tileset spacing must be at least 0.")
            Integer spacing,
            Map<String, Object> metadata
    ) {
    }

    public record TilesetGroupRequest(
            String name,
            Integer width,
            Integer height,
            String type,
            Integer orderIndex,
            Map<String, Object> metadata
    ) {
    }

    public record MoveTileRequest(
            Long targetTilesetId,
            String targetGroupId,
            Boolean duplicate
    ) {
    }

    public record TileRegionRequest(
            String clientId,
            int sourceX,
            int sourceY,
            int width,
            int height,
            List<String> blockedColors,
            List<String> deletedPixels,
            Boolean animated,
            Integer frameDuration,
            List<TileFrameRequest> frames,
            SourceRegion source
    ) {
    }

    public record TileFrameRequest(
            int sourceX,
            int sourceY,
            int width,
            int height,
            List<String> blockedColors,
            List<String> deletedPixels,
            SourceRegion source
    ) {
    }

    /** Position on a stored source image. Tiles with it do not need the uploaded image. */
    public record SourceRegion(Long imageId, int x, int y) {
    }

    public record AddedTileResponse(
            String clientId,
            int col,
            int row,
            List<Map<String, Integer>> frameSlots
    ) {
    }

    public record AddTilesResponse(
            Long tilesetId,
            String composedImageUrl,
            List<AddedTileResponse> addedTiles,
            int newComposedHeight,
            int newRows
    ) {
    }
}
