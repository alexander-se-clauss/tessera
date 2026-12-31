package tessera.tile.backend.editor;

import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Component;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.SpriteCategory;
import tessera.tile.backend.editor.model.TilesetEntity;

/** Checks references to sprites: icons of items and the HUD, held art, the player, enemy types and NPCs. */
@Component
public class SpriteReferences {

    private final TilesetRepository tilesetRepository;

    SpriteReferences(TilesetRepository tilesetRepository) {
        this.tilesetRepository = tilesetRepository;
    }

    /** For the player, enemy types and NPCs, which cannot look like an effect. */
    public void requireCharacters(ProjectEntity project, Set<Long> spriteIds) {
        requireValid(project, spriteIds, Set.of());
        for (Long spriteId : spriteIds) {
            tilesetRepository.findById(spriteId).filter(sprite -> SpriteCategory.of(sprite) != SpriteCategory.CHARACTER).ifPresent(sprite -> {
                throw new IllegalArgumentException("\"%s\" is an effect sprite. Choose a character sprite.".formatted(sprite.getName()));
            });
        }
    }

    /** Accepts sprites of every category. A stored reference to a sprite that was deleted later is accepted. Otherwise, it would block every other change. */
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
