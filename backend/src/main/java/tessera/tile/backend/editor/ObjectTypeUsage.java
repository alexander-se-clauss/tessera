package tessera.tile.backend.editor;

import java.util.List;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.MapObjectData;
import tessera.tile.backend.editor.model.ObjectTypeEntity;

/** Protects placed objects. They are stored as JSON in the maps, so the database does not check their type. */
@Component
class ObjectTypeUsage {
    private static final int LISTED_MAPS = 5;

    private final GameMapRepository maps;

    ObjectTypeUsage(GameMapRepository maps) {
        this.maps = maps;
    }

    /** A map with an object of a missing type could not be saved anymore. */
    void requireUnused(ObjectTypeEntity type) {
        requireNoObject(type.getProject().getId(), object -> type.getId().equals(object.objectTypeId()),
                "Object type \"%s\" is still used".formatted(type.getName()),
                "Remove these objects first.");
    }

    private void requireNoObject(Long projectId, Predicate<MapObjectData> isAffected, String problem, String solution) {
        List<String> names = maps.findByProjectIdOrderByUpdatedAtDesc(projectId).stream()
                .filter(map -> map.getObjects() != null && map.getObjects().stream().anyMatch(isAffected))
                .map(GameMapEntity::getName)
                .sorted()
                .toList();
        if (names.isEmpty()) return;
        String listed = names.stream().limit(LISTED_MAPS).collect(Collectors.joining(", "));
        if (names.size() > LISTED_MAPS) listed += " and %d more".formatted(names.size() - LISTED_MAPS);
        throw new ResponseStatusException(
                HttpStatus.CONFLICT, "%s on these maps: %s. %s".formatted(problem, listed, solution));
    }
}
