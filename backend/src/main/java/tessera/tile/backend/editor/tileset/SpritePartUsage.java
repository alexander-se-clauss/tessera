package tessera.tile.backend.editor.tileset;

import java.util.List;
import org.springframework.stereotype.Component;
import tessera.tile.backend.editor.TilesetRepository;
import tessera.tile.backend.editor.UsageConflict;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.TilesetEntity;

/** Protects sprites whose image the states and actions of other sprites use, which refer to them in their metadata. */
@Component
public class SpritePartUsage {
    private final TilesetRepository tilesets;

    SpritePartUsage(TilesetRepository tilesets) {
        this.tilesets = tilesets;
    }

    void requireSpriteUnused(TilesetEntity sprite) {
        List<String> names = tilesets.findByProjectIdOrderByUpdatedAtDesc(sprite.getProject().getId()).stream()
                .filter(other -> other.getAssetType() == AssetType.CHARACTER && !other.getId().equals(sprite.getId()))
                .filter(other -> SpritePartValidation.spriteIds(other.getMetadata()).contains(sprite.getId()))
                .map(TilesetEntity::getName)
                .toList();
        UsageConflict.requireNoUser(names, "Sprite \"%s\" is still used as held art or as a part by these sprites".formatted(sprite.getName()),
                "Remove it from their states and actions first.");
    }
}
