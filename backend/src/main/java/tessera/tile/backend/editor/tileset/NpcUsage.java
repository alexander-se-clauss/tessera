package tessera.tile.backend.editor.tileset;

import java.util.List;
import org.springframework.stereotype.Component;
import tessera.tile.backend.editor.GameMapRepository;
import tessera.tile.backend.editor.UsageConflict;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.MapPlacements;
import tessera.tile.backend.editor.model.TilesetEntity;

/** Protects the sprites of NPCs, which are stored as JSON in the maps. */
@Component
public class NpcUsage {
    private final GameMapRepository maps;

    NpcUsage(GameMapRepository maps) {
        this.maps = maps;
    }

    /** A map with an NPC of a missing sprite could not be saved anymore. */
    void requireSpriteUnused(TilesetEntity sprite) {
        List<String> names = maps.findByProjectIdOrderByUpdatedAtDesc(sprite.getProject().getId()).stream()
                .filter(map -> MapPlacements.everywhere(MapPlacements.ofAllPhases(map), MapPlacements::npcs).stream().anyMatch(npc -> sprite.getId().equals(npc.spriteId())))
                .map(GameMapEntity::getName)
                .toList();
        UsageConflict.requireNoUser(names, "Sprite \"%s\" is still used by NPCs on these maps".formatted(sprite.getName()),
                "Remove these NPCs or choose another sprite for them first.");
    }
}
