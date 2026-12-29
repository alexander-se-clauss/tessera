package tessera.tile.backend.editor;

import java.util.List;
import org.springframework.stereotype.Component;
import tessera.tile.backend.editor.model.EnemyTypeEntity;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.MapPlacements;
import tessera.tile.backend.editor.model.TilesetEntity;

/** Protects placed enemies, which are stored as JSON in the maps, and the sprites of enemy types. */
@Component
public class EnemyTypeUsage {
    private final GameMapRepository maps;
    private final EnemyTypeRepository types;

    EnemyTypeUsage(GameMapRepository maps, EnemyTypeRepository types) {
        this.maps = maps;
        this.types = types;
    }

    /** A map with an enemy of a missing type could not be saved anymore. */
    void requireUnused(EnemyTypeEntity type) {
        List<String> names = maps.findByProjectIdOrderByUpdatedAtDesc(type.getProject().getId()).stream()
                .filter(map -> MapPlacements.everywhere(MapPlacements.ofAllPhases(map), MapPlacements::enemies).stream().anyMatch(enemy -> type.getId().equals(enemy.enemyTypeId())))
                .map(GameMapEntity::getName)
                .toList();
        UsageConflict.requireNoUser(names, "Enemy type \"%s\" is still used on these maps".formatted(type.getName()),
                "Remove these enemies first.");
    }

    public void requireSpriteUnused(TilesetEntity sprite) {
        List<String> names = types.findBySpriteId(sprite.getId()).stream().map(EnemyTypeEntity::getName).toList();
        UsageConflict.requireNoUser(names, "Sprite \"%s\" is still used by these enemy types".formatted(sprite.getName()),
                "Choose another sprite for them first.");
    }
}
