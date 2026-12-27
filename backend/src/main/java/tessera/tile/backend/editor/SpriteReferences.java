package tessera.tile.backend.editor;

import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Component;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.TilesetEntity;

/** Checks references to sprites: icons of items and the HUD, held art, enemy types and NPCs. */
@Component
public class SpriteReferences {

    private final TilesetRepository tilesetRepository;

    SpriteReferences(TilesetRepository tilesetRepository) {
        this.tilesetRepository = tilesetRepository;
    }

    /** A stored reference to a sprite that was deleted later is accepted. Otherwise, it would block every other change. */
    public void requireValid(ProjectEntity project, Set<Long> spriteIds, Set<Long> storedIds) {
        for (Long spriteId : spriteIds) {
            Optional<TilesetEntity> sprite = tilesetRepository.findById(spriteId);
            if (sprite.isEmpty() && storedIds.contains(spriteId)) continue;
            sprite.filter(candidate -> candidate.getProject().getId().equals(project.getId()))
                    .filter(candidate -> candidate.getAssetType() == AssetType.CHARACTER)
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Sprite %d does not belong to this project or is not a character sprite.".formatted(spriteId)));
        }
    }
}
