package tessera.tile.backend.editor.tileset;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.stereotype.Component;
import tessera.tile.backend.editor.SpriteReferences;
import tessera.tile.backend.editor.TilesetRepository;
import tessera.tile.backend.editor.UsageConflict;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.TilesetEntity;

/**
 * Connects the destruction effects of tiles with the states of sprites. An effect is stored under
 * {@code contactReactions.destructionEffect} in the settings of a tile. {@link ContactReactionValidation} checks its form.
 */
@Component
public class DestructionEffects {

    private record Effect(long spriteId, String stateId) {
    }

    private final TilesetRepository tilesets;
    private final SpriteReferences spriteReferences;

    DestructionEffects(TilesetRepository tilesets, SpriteReferences spriteReferences) {
        this.tilesets = tilesets;
        this.spriteReferences = spriteReferences;
    }

    /** An effect that was stored before is accepted, also if it is broken now. Otherwise, it would block every other change. */
    void requireValid(ProjectEntity project, List<Map<String, Object>> groups, List<Map<String, Object>> storedGroups) {
        Set<Effect> added = of(groups);
        added.removeAll(of(storedGroups));
        if (added.isEmpty()) return;
        spriteReferences.requireValid(project, added.stream().map(Effect::spriteId).collect(Collectors.toSet()), Set.of());
        for (Effect effect : added) {
            boolean isPlayable = tilesets.findById(effect.spriteId())
                    .filter(sprite -> SpriteStateValidation.playableStateIds(sprite.getMetadata()).contains(effect.stateId()))
                    .isPresent();
            if (!isPlayable) throw new IllegalArgumentException("The state of a destruction effect does not exist or has no frames.");
        }
    }

    void requireSpriteUnused(TilesetEntity sprite) {
        UsageConflict.requireNoUser(tilesWith(sprite, null),
                "Sprite \"%s\" is still used by destruction effects in these tile groups".formatted(sprite.getName()),
                "Choose other effects for their tiles in Reactions first.");
    }

    /** Call it before the change. States that were not playable before do not matter. */
    void requireNoUsedStateLost(TilesetEntity sprite, AssetType newType, Map<String, Object> newMetadata) {
        if (sprite.getId() == null || sprite.getAssetType() != AssetType.CHARACTER) return;
        Set<String> lost = SpriteStateValidation.playableStateIds(sprite.getMetadata());
        if (newType == AssetType.CHARACTER) lost.removeAll(SpriteStateValidation.playableStateIds(newMetadata));
        if (lost.isEmpty()) return;
        String names = states(sprite.getMetadata())
                .filter(state -> lost.contains(state.get("id")) && !tilesWith(sprite, Set.of((String) state.get("id"))).isEmpty())
                .map(state -> "\"%s\"".formatted(state.get("name"))).sorted().collect(Collectors.joining(", "));
        UsageConflict.requireNoUser(tilesWith(sprite, lost),
                "Without frames, %s cannot be shown by destruction effects in these tile groups".formatted(names),
                "Keep the frames, or choose other effects for these tiles in Reactions first.");
    }

    /** The groups with tiles that use the sprite, or only those that use one of the states. */
    private List<String> tilesWith(TilesetEntity sprite, Set<String> stateIds) {
        return tilesets.findByProjectIdOrderByUpdatedAtDesc(sprite.getProject().getId()).stream()
                .filter(tileset -> tileset.getEditorGroups() != null)
                .flatMap(tileset -> tileset.getEditorGroups().stream()
                        .filter(group -> of(List.of(group)).stream().anyMatch(effect -> effect.spriteId() == sprite.getId()
                                && (stateIds == null || stateIds.contains(effect.stateId()))))
                        .map(group -> "%s (%s)".formatted(tileset.getName(), group.get("name"))))
                .distinct()
                .toList();
    }

    private static Set<Effect> of(List<Map<String, Object>> groups) {
        if (groups == null) return new HashSet<>();
        return groups.stream()
                .map(group -> child(child(group, "metadata"), "tileOverrides"))
                .flatMap(tiles -> tiles instanceof Map<?, ?> settings ? settings.values().stream() : Stream.empty())
                .map(tile -> child(child(tile, "contactReactions"), "destructionEffect"))
                .filter(Objects::nonNull)
                .filter(effect -> child(effect, "spriteId") instanceof Number && child(effect, "stateId") instanceof String)
                .map(effect -> new Effect(((Number) child(effect, "spriteId")).longValue(), (String) child(effect, "stateId")))
                .collect(Collectors.toCollection(HashSet::new));
    }

    private static Stream<Map<?, ?>> states(Map<String, Object> metadata) {
        return child(metadata, "states") instanceof List<?> states
                ? states.stream().filter(Map.class::isInstance).map(state -> (Map<?, ?>) state) : Stream.empty();
    }

    private static Object child(Object parent, String key) {
        return parent instanceof Map<?, ?> map ? map.get(key) : null;
    }
}
