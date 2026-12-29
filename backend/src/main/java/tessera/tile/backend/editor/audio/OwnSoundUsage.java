package tessera.tile.backend.editor.audio;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Stream;
import org.springframework.stereotype.Component;
import tessera.tile.backend.editor.EnemyTypeRepository;
import tessera.tile.backend.editor.ProjectRepository;
import tessera.tile.backend.editor.TilesetRepository;
import tessera.tile.backend.editor.tileset.TransitionSounds;

/** The clips of items, item actions, enemy types and tiles that replace a sound of the project. */
@Component
class OwnSoundUsage implements AudioClipReferences {

    private final ProjectRepository projects;
    private final EnemyTypeRepository enemyTypes;
    private final TilesetRepository tilesets;

    OwnSoundUsage(ProjectRepository projects, EnemyTypeRepository enemyTypes, TilesetRepository tilesets) {
        this.projects = projects;
        this.enemyTypes = enemyTypes;
        this.tilesets = tilesets;
    }

    @Override
    public List<String> usersOf(Long projectId, String reference) {
        Stream<String> items = projects.findById(projectId).stream()
                .flatMap(project -> project.getEquipment().items().stream())
                .filter(item -> uses(item.sounds(), reference))
                .map(item -> "Item \"%s\"".formatted(item.name()));
        Stream<String> actions = projects.findById(projectId).stream()
                .flatMap(project -> project.getEquipment().actionSets().stream())
                .filter(set -> uses(set.sounds(), reference))
                .map(set -> "Item action \"%s\"".formatted(set.name()));
        Stream<String> enemies = enemyTypes.findByProjectIdOrderByCreatedAtAsc(projectId).stream()
                .filter(type -> uses(type.getConfig().sounds(), reference))
                .map(type -> "Enemy \"%s\"".formatted(type.getName()));
        Stream<String> tiles = tilesets.findByProjectIdOrderByUpdatedAtDesc(projectId).stream()
                .filter(tileset -> TransitionSounds.of(tileset.getEditorGroups()).contains(reference))
                .map(tileset -> "A tile of \"%s\"".formatted(tileset.getName()));
        return Stream.of(items, actions, enemies, tiles).flatMap(Function.identity()).toList();
    }

    private static boolean uses(Map<String, String> sounds, String reference) {
        return sounds != null && sounds.containsValue(reference);
    }
}
