package tessera.tile.backend.editor.audio;

import java.util.List;
import java.util.stream.Stream;
import org.springframework.stereotype.Component;
import tessera.tile.backend.editor.GameMapRepository;
import tessera.tile.backend.editor.MapGroupRepository;

/** The clips that map groups and maps play as music. */
@Component
class AreaMusicUsage implements AudioClipReferences {

    private final MapGroupRepository groups;
    private final GameMapRepository maps;

    AreaMusicUsage(MapGroupRepository groups, GameMapRepository maps) {
        this.groups = groups;
        this.maps = maps;
    }

    @Override
    public List<String> usersOf(Long projectId, String reference) {
        return Stream.concat(
                groups.findNamesByMusic(projectId, reference).stream().map("Map group \"%s\""::formatted),
                maps.findNamesByMusic(projectId, reference).stream().map("Map \"%s\""::formatted)
        ).toList();
    }
}
